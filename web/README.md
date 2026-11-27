# Village Explorers web

The public website, plus reserved routes for the family and admin portals. See `../docs/ARCHITECTURE.md` for decisions and what is intentionally unfinished.

```
npm install
npm run dev     # http://localhost:4500
npm run build
```

Logo files in `public/brand` and `app/` are copied from `../logo` by `npm run brand:sync`. Don't edit them here.

Database authorization tests (fictional data, in-process Postgres, no services needed):

```
npm run test:db
```
