# Fable Arcade

An independent, Vietnamese-first storefront-style gallery for the Awesome Fable 5.2 catalog. Projects, previews and descriptions are credited to their original creators and the upstream catalog. This gallery does not host the works themselves.

## Local preview
From the root of the upstream checkout or a fork, run `bash gallery/build.sh` (requires ImageMagick), then `python3 -m http.server 8000 --directory dist`. Open http://localhost:8000. The generated `dist` is ready for any static host. Rebuild after updating upstream data and assets. Each detail view is linkable as `#work-ID`.

Theme, layout, sort and saved items are stored on the current browser. External demos open on their original sites and may have their own browser requirements.
