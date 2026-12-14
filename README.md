# OncoLens Frontend (standalone)
React 19 + TypeScript + Vite + Tailwind. Not yet connected to any backend.

    cp .env.example .env   # set VITE_API_BASE_URL to your FastAPI server
    npm install && npm run dev

- All HTTP calls live in `src/services/api.ts`; response types in `src/types/index.ts` are **assumed shapes**, adjust them to your FastAPI models.
- "Sample preview" (top bar, on by default) shows placeholder data from `src/data/sample.ts`. Turn it off to call the API.
- Your FastAPI app needs CORS enabled for the Vite dev origin.
