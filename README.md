# Category Audit MVP (Next.js + Supabase + OpenAI)

This is a **no-auth MVP** to run a simple category audit for 4–10 brands and generate **slide-ready** outputs:
- Category norms (3 messaging + 3 offer + 3 expression)
- 3 homogeneity statements
- Client vs category (match / deviate / unclear)
- Implications (brand + design)

## 0) What you need
- GitHub account
- Vercel account
- Supabase project
- OpenAI API key

## 1) Set up Supabase
1. Create a new Supabase project.
2. In Supabase → SQL editor, run the SQL in `supabase/schema.sql`.
3. In Supabase → Storage, create a bucket called `uploads` (public or private is fine for MVP).

## 2) Configure env vars
Copy `.env.example` to `.env.local` and fill:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only)
- `OPENAI_API_KEY`
- `OPENAI_MODEL` (default: `gpt-4.1-mini`)

## 3) Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000

## 4) Deploy to Vercel
1. Push this repo to GitHub.
2. In Vercel: New Project → Import your repo.
3. Add the same env vars in Vercel Project Settings → Environment Variables.
4. Deploy.

## Notes
- This MVP processes a run **synchronously** in the API route. Keep sources small.
- Social links are stored and included as context but are not automatically fetched (MVP).
- PDF uploads are stored in Supabase Storage; parsing is not included in MVP.

