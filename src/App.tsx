import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import type { Session } from '@supabase/supabase-js';
import { CloudStatusBar } from './components/CloudStatusBar';
import { EncoderPage } from './components/EncoderPage';
import { HistoryAboutPage } from './components/HistoryAboutPage';
import { LoginPage } from './components/LoginPage';
import { SidebarNav } from './components/SidebarNav';
import { SimulatorPage } from './components/SimulatorPage';
import { SustainabilityPage } from './components/SustainabilityPage';
import { AuthUser, clearGuestSession, loadGuestSession } from './core/auth';
import { buildDemoImageFile, buildDemoTextFile } from './core/demoAssets';
import {
  clearAllCloudRuns,
  deleteCloudRun,
  fetchCloudRuns,
  importLocalRunsToCloud,
  insertCloudRun,
} from './core/runsRepository';
import { runSelfTests } from './core/selfTest';
import {
  MAX_INLINE_BYTES,
  base64ToBytes,
  bytesToBase64,
  clearHistory as clearLocalHistory,
  loadHistory,
  saveHistory,
} from './core/storage';
import { SustainabilityInputs } from './core/sustainabilityCalc';
import {
  DATA_CENTER_LOCATIONS,
  DataCenterLocationId,
} from './config/sustainabilityModel';
import {
  ThemeId,
  applyTheme,
  getThemeDefinition,
  loadStoredTheme,
} from './core/theme';
import {
  AppPage,
  EncodedPackage,
  HistoryRecord,
  RecoveryCurvePoint,
  RedundancyLevel,
  SelfTestReport,
  SimulationParams,
  SimulationResult,
} from './core/types';
import { helixWorker } from './core/workerClient';
import {
  getAppRedirectUrl,
  getSafeAvatarUrl,
  isSupabaseConfigured,
  supabase,
} from './lib/supabase';

const DEFAULT_SIM_PARAMS: SimulationParams = {
  substitutionRate: 0.008,
  indelRate: 0.003,
  strandLossRate: 0.1,
  storageYears: 100,
};

const DEFAULT_SUSTAINABILITY_INPUTS: SustainabilityInputs = {
  amount: 100,
  unit: 'TB',
  years: 50,
  storageType: 'hdd',
  location: 'global',
};

const SUSTAINABILITY_LOCATION_KEY = 'helixvault_sustainability_location_v1';

function loadSustainabilityLocation(): DataCenterLocationId {
  try {
    const raw = window.localStorage.getItem(SUSTAINABILITY_LOCATION_KEY);
    if (raw && raw in DATA_CENTER_LOCATIONS) {
      return raw as DataCenterLocationId;
    }
  } catch {
    // ignore storage errors
  }
  return 'global';
}

function mapSupabaseSessionToUser(session: Session): AuthUser {
  const u = session.user;
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const appMeta = (u.app_metadata ?? {}) as Record<string, unknown>;
  const isGithub = appMeta.provider === 'github';
  const name =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.user_name === 'string' && meta.user_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    u.email ||
    'HelixVault User';
  const avatarUrl = getSafeAvatarUrl(meta.avatar_url);

  return {
    id: u.id,
    name,
    email: u.email ?? '',
    isGuest: false,
    createdAt: u.created_at ?? new Date().toISOString(),
    avatarUrl,
    provider: isGithub ? 'github' : 'email',
  };
}

export default function App() {
  // Theme state
  const [themeId, setThemeId] = useState<ThemeId>(() => loadStoredTheme());
  const activeTheme = useMemo(() => getThemeDefinition(themeId), [themeId]);

  // Guest-only local session + real Supabase Auth session
  const [localUser, setLocalUser] = useState<AuthUser | null>(() => loadGuestSession());
  const [supabaseSession, setSupabaseSession] = useState<Session | null>(null);
  const [isGithubLoading, setIsGithubLoading] = useState(false);

  const cloudUser = useMemo(
    () => (supabaseSession ? mapSupabaseSessionToUser(supabaseSession) : null),
    [supabaseSession]
  );
  const activeUser = cloudUser ?? localUser;
  const isCloudUser = cloudUser !== null;

  // Network offline tracking
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );

  // History state (local vs cloud)
  const [localHistory, setLocalHistory] = useState<HistoryRecord[]>(() => loadHistory());
  const [cloudHistory, setCloudHistory] = useState<HistoryRecord[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isImportingLocal, setIsImportingLocal] = useState(false);
  const [usingCloudFallback, setUsingCloudFallback] = useState(false);

  const displayedHistory = isCloudUser && !usingCloudFallback ? cloudHistory : localHistory;

  useEffect(() => {
    applyTheme(themeId);
  }, [themeId]);

  // Track online/offline state cleanly
  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Listen to Supabase auth state and restore session across refreshes
  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mounted) return;
        if (error) {
          setCloudError(`Auth session error: ${error.message}`);
          return;
        }
        setSupabaseSession(data.session ?? null);
      })
      .catch(() => {
        if (mounted) {
          setCloudError('Supabase is unreachable. Continuing with local history.');
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSupabaseSession(session ?? null);
      if (session) {
        setCloudError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshCloudHistory = useCallback(async () => {
    if (!supabase || !supabaseSession) return;
    setIsLoadingHistory(true);
    setCloudError(null);

    const res = await fetchCloudRuns();
    setIsLoadingHistory(false);

    if (res.error) {
      setCloudError(res.error);
      setUsingCloudFallback(true);
      if (res.offline) setIsOffline(true);
      return;
    }

    setUsingCloudFallback(false);
    setCloudHistory(res.data ?? []);
  }, [supabaseSession]);

  // Load runs from Supabase whenever the user signs in (or reconnects)
  useEffect(() => {
    if (supabaseSession && !isOffline) {
      void refreshCloudHistory();
    } else if (!supabaseSession) {
      setCloudHistory([]);
      setUsingCloudFallback(false);
      setCloudError(null);
    }
  }, [isOffline, refreshCloudHistory, supabaseSession]);

  const handleSelectTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
    applyTheme(id);
  }, []);

  // Navigation & Encoder state
  const [activePage, setActivePage] = useState<AppPage>('encoder');
  const [redundancy, setRedundancy] = useState<RedundancyLevel>('medium');
  const [encodedPkg, setEncodedPkg] = useState<EncodedPackage | null>(null);
  const [activeSampleKind, setActiveSampleKind] = useState<'demo-text' | 'demo-image' | undefined>(
    undefined
  );

  // Encoding worker state
  const [isEncoding, setIsEncoding] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [encodePhase, setEncodePhase] = useState('');
  const [encodeError, setEncodeError] = useState<string | null>(null);

  // Simulator worker state
  const [simParams, setSimParams] = useState<SimulationParams>(DEFAULT_SIM_PARAMS);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [simPhase, setSimPhase] = useState('');

  // Monte Carlo recovery curve state
  const [curveData, setCurveData] = useState<RecoveryCurvePoint[] | null>(null);
  const [isSweeping, setIsSweeping] = useState(false);
  const [sweepProgress, setSweepProgress] = useState(0);

  // Sustainability state
  const [sustInputs, setSustInputs] = useState<SustainabilityInputs>(() => ({
    ...DEFAULT_SUSTAINABILITY_INPUTS,
    location: loadSustainabilityLocation(),
  }));

  useEffect(() => {
    try {
      window.localStorage.setItem(SUSTAINABILITY_LOCATION_KEY, sustInputs.location);
    } catch {
      // ignore storage errors
    }
  }, [sustInputs.location]);

  // Self-tests & toast
  const [selfTest, setSelfTest] = useState<SelfTestReport | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isDemoRunning, setIsDemoRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const handleGitHubSignIn = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      showToast('Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to enable cloud sign-in.');
      return;
    }
    setIsGithubLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: getAppRedirectUrl(),
        },
      });
      if (error) {
        showToast(`GitHub sign-in failed: ${error.message}`);
        setIsGithubLoading(false);
      }
    } catch {
      showToast('Could not reach Supabase for GitHub sign-in.');
      setIsGithubLoading(false);
    }
  }, [showToast]);

  const handleSignOut = useCallback(async () => {
    if (supabase && supabaseSession) {
      try {
        await supabase.auth.signOut();
      } catch {
        // still clear UI state even if offline
      }
      setSupabaseSession(null);
      setCloudHistory([]);
      setCloudError(null);
      setUsingCloudFallback(false);
    }
    clearGuestSession();
    setLocalUser(null);
  }, [supabaseSession]);

  const handleRunSelfTests = useCallback(async () => {
    setIsTesting(true);
    const report = await runSelfTests();
    setSelfTest(report);
    setIsTesting(false);
    if (import.meta.env.DEV) {
      console.info(
        `[HelixVault Self-Test] ${report.allPassed ? 'ALL PASSED' : 'FAILURES DETECTED'} (${report.totalDurationMs.toFixed(1)} ms)`,
        report.checks
      );
    }
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) {
      void handleRunSelfTests();
    }
  }, [handleRunSelfTests]);

  const upsertLocalHistory = useCallback((record: HistoryRecord) => {
    setLocalHistory((prev) => {
      const next = [record, ...prev.filter((r) => r.id !== record.id)].slice(0, 30);
      saveHistory(next);
      return next;
    });
  }, []);

  const encodeFile = useCallback(
    async (
      fileName: string,
      fileType: string,
      bytes: Uint8Array,
      level: RedundancyLevel,
      sampleKind?: 'demo-text' | 'demo-image'
    ): Promise<EncodedPackage | null> => {
      setEncodeError(null);
      setIsEncoding(true);
      setEncodeProgress(0);
      setEncodePhase('Preparing file bytes…');
      setSimResult(null);
      setActiveSampleKind(sampleKind);

      try {
        const res = await helixWorker.encode(bytes, level, (p, phase) => {
          setEncodeProgress(p);
          setEncodePhase(phase);
        });

        const pkg: EncodedPackage = {
          fileName,
          fileType,
          fileSize: bytes.length,
          sha256: res.sha256,
          redundancy: level,
          strands: res.strands,
          stats: res.stats,
          originalBytes: bytes,
          createdAt: new Date().toISOString(),
        };

        setEncodedPkg(pkg);
        setEncodeProgress(1);

        // If user is not signed into Supabase, continue keeping history in localStorage as before
        if (!isCloudUser) {
          const record: HistoryRecord = {
            id: `${fileName}-${level}-${res.sha256.slice(0, 10)}`,
            fileName,
            fileType,
            fileSize: bytes.length,
            createdAt: pkg.createdAt,
            redundancy: level,
            totalStrands: res.stats.totalStrands,
            totalBases: res.stats.totalBases,
            gcPercent: res.stats.gcPercent,
            longestHomopolymer: res.stats.longestHomopolymer,
            originalSha256: res.sha256,
            sampleKind,
            inlineBase64: !sampleKind && bytes.length <= MAX_INLINE_BYTES ? bytesToBase64(bytes) : undefined,
          };
          upsertLocalHistory(record);
        }

        return pkg;
      } catch (err) {
        setEncodeError(err instanceof Error ? err.message : 'Failed to encode file.');
        return null;
      } finally {
        setIsEncoding(false);
      }
    },
    [isCloudUser, upsertLocalHistory]
  );

  const handleRedundancyChange = useCallback(
    (level: RedundancyLevel) => {
      setRedundancy(level);
      if (encodedPkg && !isEncoding) {
        void encodeFile(
          encodedPkg.fileName,
          encodedPkg.fileType,
          encodedPkg.originalBytes,
          level,
          activeSampleKind
        );
      }
    },
    [activeSampleKind, encodeFile, encodedPkg, isEncoding]
  );

  const runSimulation = useCallback(
    async (pkgOverride?: EncodedPackage, paramsOverride?: SimulationParams) => {
      const targetPkg = pkgOverride ?? encodedPkg;
      const targetParams = paramsOverride ?? simParams;
      if (!targetPkg) return;

      setIsSimulating(true);
      setSimProgress(0);
      setSimPhase('Initializing error model…');

      try {
        const result = await helixWorker.simulate(
          targetPkg.strands,
          targetPkg.originalBytes,
          targetPkg.sha256,
          targetPkg.redundancy,
          targetParams,
          (p, phase) => {
            setSimProgress(p);
            setSimPhase(phase);
          }
        );

        setSimResult(result);

        const finishedRecord: HistoryRecord = {
          id: `${targetPkg.fileName}-${targetPkg.redundancy}-${targetPkg.sha256.slice(0, 10)}-${Date.now()}`,
          fileName: targetPkg.fileName,
          fileType: targetPkg.fileType,
          fileSize: targetPkg.fileSize,
          createdAt: new Date().toISOString(),
          redundancy: targetPkg.redundancy,
          totalStrands: targetPkg.stats.totalStrands,
          totalBases: targetPkg.stats.totalBases,
          gcPercent: targetPkg.stats.gcPercent,
          longestHomopolymer: targetPkg.stats.longestHomopolymer,
          originalSha256: targetPkg.sha256,
          sampleKind: activeSampleKind,
          inlineBase64:
            !activeSampleKind && targetPkg.originalBytes.length <= MAX_INLINE_BYTES
              ? bytesToBase64(targetPkg.originalBytes)
              : undefined,
          simulation: {
            params: targetParams,
            status: result.status,
            sha256Match: result.sha256Match,
            byteAccuracyPercent: result.byteAccuracyPercent,
            strandsRecoveredByEcc: result.strandsRecoveredByEcc,
            strandsUnrecoverable: result.strandsUnrecoverable,
          },
        };

        // Logged into Supabase: insert every finished run into public.runs
        if (isCloudUser && supabaseSession) {
          const saved = await insertCloudRun(finishedRecord);
          if (saved.error || !saved.data) {
            setCloudError(saved.error ?? 'Could not save run to cloud.');
            if (saved.offline) setIsOffline(true);
            setUsingCloudFallback(true);
            upsertLocalHistory(finishedRecord);
            showToast('Cloud unavailable — run saved locally instead.');
          } else {
            setCloudError(null);
            setUsingCloudFallback(false);
            setCloudHistory((prev) => [saved.data!, ...prev]);
          }
        } else {
          // Local mode: update or prepend inside localStorage
          const stableId = `${targetPkg.fileName}-${targetPkg.redundancy}-${targetPkg.sha256.slice(0, 10)}`;
          upsertLocalHistory({ ...finishedRecord, id: stableId });
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Simulation failed.');
      } finally {
        setIsSimulating(false);
      }
    },
    [activeSampleKind, encodedPkg, isCloudUser, showToast, simParams, supabaseSession, upsertLocalHistory]
  );

  const handleImportLocalRuns = useCallback(async () => {
    if (!isCloudUser || localHistory.length === 0) return;
    setIsImportingLocal(true);
    setCloudError(null);

    const res = await importLocalRunsToCloud(localHistory);
    setIsImportingLocal(false);

    if (res.error) {
      setCloudError(res.error);
      if (res.offline) setIsOffline(true);
      showToast(res.error);
      return;
    }

    const importedCount = localHistory.length;
    clearLocalHistory();
    setLocalHistory([]);
    setUsingCloudFallback(false);
    await refreshCloudHistory();
    showToast(`Imported ${importedCount} ${importedCount === 1 ? 'run' : 'runs'} to Supabase.`);
  }, [isCloudUser, localHistory, refreshCloudHistory, showToast]);

  const handleRunSweep = useCallback(async () => {
    setIsSweeping(true);
    setSweepProgress(0);
    try {
      const points = await helixWorker.sweep((p) => setSweepProgress(p));
      setCurveData(points);
    } catch {
      showToast('Unable to run Monte Carlo recovery sweep.');
    } finally {
      setIsSweeping(false);
    }
  }, [showToast]);

  const handleLoadSample = useCallback(
    async (kind: 'image' | 'text', navigateToSimulator = false) => {
      const file = kind === 'image' ? await buildDemoImageFile() : buildDemoTextFile();
      const pkg = await encodeFile(
        file.name,
        file.type,
        file.bytes,
        redundancy,
        kind === 'image' ? 'demo-image' : 'demo-text'
      );
      if (pkg) {
        showToast(`Encoded ${file.name} into ${pkg.stats.totalStrands.toLocaleString()} DNA strands.`);
        if (navigateToSimulator) {
          setActivePage('simulator');
        }
      }
    },
    [encodeFile, redundancy, showToast]
  );

  const handleRunFullDemo = useCallback(
    async (mode: 'image' | 'text') => {
      setIsDemoRunning(true);
      try {
        const sample = mode === 'image' ? await buildDemoImageFile() : buildDemoTextFile();
        const level: RedundancyLevel = 'medium';
        setRedundancy(level);
        const demoParams: SimulationParams = {
          substitutionRate: 0.008,
          indelRate: 0.002,
          strandLossRate: 0.1,
          storageYears: 120,
        };
        setSimParams(demoParams);
        setSustInputs((prev) => ({
          ...prev,
          amount: 500,
          unit: 'TB',
          years: 50,
          storageType: 'hdd',
        }));

        const pkg = await encodeFile(
          sample.name,
          sample.type,
          sample.bytes,
          level,
          mode === 'image' ? 'demo-image' : 'demo-text'
        );
        if (pkg) {
          await runSimulation(pkg, demoParams);
          void handleRunSweep();
          setActivePage('simulator');
          showToast(`Demo complete: ${sample.name} encoded, damaged & verified.`);
        }
      } finally {
        setIsDemoRunning(false);
      }
    },
    [encodeFile, handleRunSweep, runSimulation, showToast]
  );

  const handleReopenHistory = useCallback(
    async (record: HistoryRecord) => {
      setRedundancy(record.redundancy);
      if (record.simulation?.params) {
        setSimParams(record.simulation.params);
      }

      if (record.sampleKind === 'demo-image') {
        const file = await buildDemoImageFile();
        const pkg = await encodeFile(file.name, file.type, file.bytes, record.redundancy, 'demo-image');
        if (pkg && record.simulation?.params) {
          await runSimulation(pkg, record.simulation.params);
          setActivePage('simulator');
        } else {
          setActivePage('encoder');
        }
        return;
      }

      if (record.sampleKind === 'demo-text') {
        const file = buildDemoTextFile();
        const pkg = await encodeFile(file.name, file.type, file.bytes, record.redundancy, 'demo-text');
        if (pkg && record.simulation?.params) {
          await runSimulation(pkg, record.simulation.params);
          setActivePage('simulator');
        } else {
          setActivePage('encoder');
        }
        return;
      }

      if (record.inlineBase64) {
        try {
          const bytes = base64ToBytes(record.inlineBase64);
          const pkg = await encodeFile(record.fileName, record.fileType, bytes, record.redundancy);
          if (pkg && record.simulation?.params) {
            await runSimulation(pkg, record.simulation.params);
            setActivePage('simulator');
          } else {
            setActivePage('encoder');
          }
          return;
        } catch {
          // fall through
        }
      }

      setActivePage('encoder');
      showToast(`Restored settings for ${record.fileName}. Re-upload the file to inspect strands.`);
    },
    [encodeFile, runSimulation, showToast]
  );

  const handleDeleteHistory = useCallback(
    async (id: string) => {
      if (isCloudUser && !usingCloudFallback) {
        const res = await deleteCloudRun(id);
        if (res.error) {
          setCloudError(res.error);
          if (res.offline) setIsOffline(true);
          showToast(res.error);
          return;
        }
        setCloudHistory((prev) => prev.filter((r) => r.id !== id));
        showToast('Run deleted from Supabase.');
        return;
      }

      setLocalHistory((prev) => {
        const next = prev.filter((r) => r.id !== id);
        saveHistory(next);
        return next;
      });
    },
    [isCloudUser, showToast, usingCloudFallback]
  );

  const handleClearHistory = useCallback(async () => {
    if (isCloudUser && !usingCloudFallback && supabaseSession) {
      const res = await clearAllCloudRuns(supabaseSession.user.id);
      if (res.error) {
        setCloudError(res.error);
        if (res.offline) setIsOffline(true);
        showToast(res.error);
        return;
      }
      setCloudHistory([]);
      showToast('Cleared all cloud runs.');
      return;
    }

    setLocalHistory([]);
    saveHistory([]);
  }, [isCloudUser, showToast, supabaseSession, usingCloudFallback]);

  // Show Login Page when neither a Supabase session nor Guest session is active
  if (!activeUser) {
    return (
      <MotionConfig reducedMotion="user">
        <LoginPage
          activeTheme={themeId}
          onSelectTheme={handleSelectTheme}
          onSupabaseSession={(session) => {
            clearGuestSession();
            setLocalUser(null);
            setSupabaseSession(session);
            setActivePage('encoder');
            const mapped = mapSupabaseSessionToUser(session);
            showToast(`Welcome, ${mapped.name}.`);
          }}
          onGuestAuthenticated={(guestUser) => {
            setLocalUser(guestUser);
            setActivePage('encoder');
            showToast(`Welcome, ${guestUser.name}.`);
          }}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col lg:flex-row">
        <SidebarNav
          activePage={activePage}
          onNavigate={setActivePage}
          onRunDemo={handleRunFullDemo}
          isDemoRunning={isDemoRunning}
          hasEncodedData={encodedPkg !== null}
          historyCount={displayedHistory.length}
          activeTheme={themeId}
          onSelectTheme={handleSelectTheme}
          user={activeUser}
          onSignOut={() => void handleSignOut()}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-5 sm:py-7 pb-24 lg:pb-12 max-w-[1360px] mx-auto w-full">
          <CloudStatusBar
            isCloudUser={isCloudUser}
            user={activeUser}
            onGitHubSignIn={() => void handleGitHubSignIn()}
            onSignOut={() => void handleSignOut()}
            isGithubLoading={isGithubLoading}
            cloudError={cloudError}
            isOffline={isOffline}
            isSupabaseConfigured={isSupabaseConfigured}
          />

          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'encoder' && (
                <EncoderPage
                  encodedPkg={encodedPkg}
                  redundancy={redundancy}
                  onRedundancyChange={handleRedundancyChange}
                  onEncodeFile={(name, type, bytes, level) =>
                    void encodeFile(name, type, bytes, level)
                  }
                  isEncoding={isEncoding}
                  progress={encodeProgress}
                  progressPhase={encodePhase}
                  errorMessage={encodeError}
                  onClearError={() => setEncodeError(null)}
                  onGoToSimulator={() => setActivePage('simulator')}
                  onLoadSample={(kind) => void handleLoadSample(kind, false)}
                />
              )}

              {activePage === 'simulator' && (
                <SimulatorPage
                  encodedPkg={encodedPkg}
                  params={simParams}
                  onParamsChange={setSimParams}
                  simResult={simResult}
                  onRunSimulation={(override) => void runSimulation(undefined, override)}
                  isSimulating={isSimulating}
                  progress={simProgress}
                  progressPhase={simPhase}
                  curveData={curveData}
                  isSweeping={isSweeping}
                  sweepProgress={sweepProgress}
                  onRunSweep={() => void handleRunSweep()}
                  onGoToEncoder={() => setActivePage('encoder')}
                  onLoadSampleImage={() => void handleLoadSample('image', true)}
                  theme={activeTheme}
                />
              )}

              {activePage === 'sustainability' && (
                <SustainabilityPage
                  inputs={sustInputs}
                  onInputsChange={setSustInputs}
                  theme={activeTheme}
                />
              )}

              {activePage === 'history' && (
                <HistoryAboutPage
                  history={displayedHistory}
                  onReopen={(rec) => void handleReopenHistory(rec)}
                  onDelete={(id) => void handleDeleteHistory(id)}
                  onClearAll={() => void handleClearHistory()}
                  selfTest={selfTest}
                  isTesting={isTesting}
                  onRunSelfTests={() => void handleRunSelfTests()}
                  isCloudUser={isCloudUser}
                  isLoadingHistory={isLoadingHistory}
                  cloudError={cloudError}
                  onRefreshCloud={() => void refreshCloudHistory()}
                  pendingLocalRunsCount={isCloudUser ? localHistory.length : 0}
                  isImportingLocal={isImportingLocal}
                  onImportLocalRuns={() => void handleImportLocalRuns()}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Transient notification toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 px-4 py-2.5 rounded-lg bg-[var(--hv-surface-solid)] border border-[var(--hv-accent-border)] text-xs font-medium text-[var(--hv-text)] shadow-xl"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
