# Visual asset manifest

No image-generation service was available while this was built, so every illustration is **original vector artwork**, drawn in code by [`scripts/generate_assets.py`](../scripts/generate_assets.py). There are no stock photos, hotlinks or third-party images, so there are no licensing questions. You can regenerate everything with `make assets`. The machine-readable manifest, which records each file's purpose, where it is used, and its license, is at [`apps/web/public/assets/manifest.json`](../apps/web/public/assets/manifest.json).

**Style:** soft 3D built from layered gradients, specular highlights and contact shadows, in the brand palette (navy `#0A1A3F`, electric blue `#1E6BFF`, cyan `#22D3EE`, ice white).

| Group | Files | Where it appears |
|---|---|---|
| Characters (consistent across pages) | `doctors/doctor-male.svg` (Dr. Hamza, tablet), `doctors/doctor-female.svg` (Dr. Amna, waving), `doctors/pharmacist-hijab.svg` (pharmacist Sara) | Landing hero, login, registration, customer dashboard, pharmacy dashboard, tracking, About, How it works, feedback |
| 3D objects | `illustrations/{shield,capsule,bottle,blister,cross}-3d.svg`, `stethoscope.svg`, `hero-scene.svg` | Landing hero, auth panels, medicine search banner, content pages, delivery dashboard |
| Scenes | `illustrations/banner.svg`, `illustrations/analytics.svg` | Landing CTA, admin and analyst dashboards, admin login |
| Medicine thumbnails | `medicines/{tablet,capsule,syrup,suspension,drops,inhaler,cream,ointment,gel,injection,sachet,other}.svg` | Search results, medicine details, favorites, reserve page, add-medicine picker |
| Categories | `categories/{pain-fever,antibiotics,gastro,respiratory,diabetes,cardio,allergy,vitamins,dermatology,children}.svg` | Landing categories, search page, admin categories |
| Pharmacy | `pharmacy/storefront-{1,2,3}.svg`, `pharmacy/interior.svg` | Pharmacy cards and details, featured pharmacies, About, pharmacy profile |
| Empty/error states | `empty/{search,box,bell,error}.svg` | `EmptyState` / `ErrorState` components |
| Brand | `brand/logo-mark.svg` | Navbar, sidebar, footer, favicon |

## Product identity rule
Medicine images are **generic illustrations of the dosage form**, never photos of the actual product. The `medicines.image_is_illustrative` flag defaults to `true`, and the medicine details page shows "Illustrative image — not a photo of this exact product". When you have verified product photos (for example from manufacturers), upload them, set `image_url`, and set `image_is_illustrative = false`.

## Fallbacks and checks
* `Illustration` (in `components/brand/Logo.tsx`) falls back to `capsule-3d.svg` if an image fails to load.
* Every static `/assets/...` reference in the code was checked against the files on disk (all 15 resolve), along with the dynamic category and medicine paths used by seed data. `e2e/public.spec.ts` checks that landing-page images actually load in a browser.

## Replacing with rendered 3D art later
To swap in renders from an image generator (Midjourney, DALL·E, Blender and so on), keep the same file names but use `.webp` with transparency. Update the paths in one place by searching for `/assets/`, and keep each character's face and coat consistent across pages.
