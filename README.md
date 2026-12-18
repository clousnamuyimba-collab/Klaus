# HubTeacher

Free Ugandan study notes, lesson plans and past papers — a fast, 100% static website hosted free on GitHub Pages.

**Live site:** https://clousnamuyimba-collab.github.io/Klaus

## Folder structure

```
clousnamuyimba-collab.github.io/Klaus/
├── index.html          Page layout (header, search, library, community, footer)
├── style.css           All styles (mobile-first)
├── script.js           Resource list + live search and filters
├── .nojekyll           Tells GitHub Pages to serve files as-is
├── assets/
│   └── favicon.svg     Logo / browser tab icon
└── resources/
    ├── nursery/        Nursery PDFs
    ├── primary/        P.1 – P.7 PDFs
    ├── olevel/         S.1 – S.4 PDFs
    └── alevel/         S.5 – S.6 PDFs
```

## Add a new resource (2 minutes)

1. Save the PDF in the right folder. Use **lowercase letters, numbers and dashes only**, for example `resources/primary/p6-maths-notes.pdf`.
2. Open `script.js`, copy one entry in `RESOURCES`, paste it at the top of the list, and edit the details.
3. Commit and push:
   ```bash
   git add .
   git commit -m "Add P.6 Maths notes"
   git push
   ```
   The live site updates in about a minute.

> The six PDFs included are labelled **sample placeholders**. Replace each one with your real document (same file name), and update its `size` and `pages` in `script.js`.

## Keep PDFs small

- GitHub warns on files over 50 MiB and **blocks files over 100 MiB**. Uploads through the GitHub website are limited to 25 MiB.
- The whole site should stay under **1 GB**.
- **Aim for under 5 MB per PDF**, so pages are quick on mobile data:
  - When exporting from Word, choose **"Minimum size (publishing online)"**.
  - Scan at **150–200 dpi in black and white or greyscale**, not 600 dpi colour.
  - Compress with a free tool such as iLovePDF or Smallpdf ("Compress PDF"), or with Ghostscript:
    ```bash
    gs -sDEVICE=pdfwrite -dPDFSETTINGS=/ebook -dNOPAUSE -dBATCH -sOutputFile=small.pdf big.pdf
    ```
- For very large files (for example video, or huge scanned past-paper books), upload them to Google Drive and put the share link in the `file` field instead.

## Preview locally

Double-click `index.html`, or run a tiny local server:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

## Copyright

Only upload material you wrote or have permission to share. UNEB past papers and published textbooks are copyrighted; get permission before sharing them.
