# HelixVault

## What HelixVault is

HelixVault is a browser-based DNA data storage simulator. It helps you encode files into DNA-like strands, simulate storage errors, recover data, and review the results.

## Main features

- Encode text and image files into DNA-like strands.
- Run simulations with strand loss, substitutions, and insertions or deletions.
- Recover encoded data and compare it with the original file.
- View run history and detailed recovery results.
- Switch themes and view sustainability information.
- Use email or GitHub sign-in to save run history in Supabase.

## Tech stack

- React and TypeScript
- Vite
- Tailwind CSS
- Supabase Auth and Supabase Database
- GitHub Actions and GitHub Pages

## Run it locally

You need Node.js and npm.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` in the project root and add these variable names:

   ```env
   VITE_SUPABASE_URL=
   VITE_SUPABASE_PUBLISHABLE_KEY=
   ```

   Put your Supabase project values after the equals signs.

3. Start the local development server:

   ```bash
   npm run dev
   ```

   Open the local address shown by Vite. The app uses the `/Helixvault/` base path.

## Supabase setup

HelixVault expects a `runs` table in Supabase. The table stores each saved run, including its file details, settings, result, status, and the user ID that owns it.

Row Level Security must be enabled on the `runs` table. The table policies should allow a logged-in user to read, insert, update, and delete only their own rows. The app uses `auth.uid()` to identify the current user.

Enable both Email and GitHub sign-in in Supabase Auth. Add the GitHub Pages app address as an allowed redirect URL in Supabase. For GitHub sign-in, also add the GitHub OAuth app details in Supabase.

## Deployment to GitHub Pages

The repository includes a GitHub Actions workflow at `.github/workflows/deploy.yml`. Every push to `main` builds the app and publishes the `dist` folder to GitHub Pages.

In GitHub, enable Pages with **GitHub Actions** as the source. Add these repository secrets:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The workflow reads these secrets during the build.

## Run history

Run history is saved only for logged-in users when Supabase is configured. Guest mode keeps runs in the browser only.
