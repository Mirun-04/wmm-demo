# WMM Event & Activity Platform — Interactive Frontend Demo

Frontend-only clickable prototype built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Zustand**, **Recharts**, **TanStack Table**, and **dnd-kit**.

> All data is fictional seed data stored in the browser (`localStorage` + `IndexedDB` for sample uploads). No backend, database, or environment variables are required.

---

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Host on GitHub Pages (Free, Automatic)

This project is pre-configured for **static export** (`output: "export"`) and includes `.github/workflows/deploy-pages.yml`.

1. Create a new GitHub repository and push this folder to the `main` branch.
2. Open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait ~1–2 minutes for the workflow in the **Actions** tab to finish. Your live client demo URL will appear under **Settings → Pages**.

*(You can also deploy directly on **Vercel** or **Netlify** by importing the GitHub repo — no extra config needed.)*

---

## Demo Accounts

On the `/login` screen, choose the matching **Role**, click/enter the **email**, and enter **any 6-digit code except `000000`**.

| Role | Email | Demo Switcher Password |
|---|---|---|
| Super Admin | `meera.iyer@wmm.example` | `admin@wmm` |
| Event Owner / CS Lead | `rohan.shah@wmm.example` | `owner@wmm` |
| Ops / Producer | `divya.rao@wmm.example` | `ops@wmm` |
| Finance | `arjun.nair@wmm.example` | `finance@wmm` |
| Approver | `sanjay.menon@wmm.example` | `approver@wmm` |
| Invited (first-time flow) | `priya.kulkarni@wmm.example` | — |
| Deactivated (blocked flow) | `kabir.malhotra@wmm.example` | — |
