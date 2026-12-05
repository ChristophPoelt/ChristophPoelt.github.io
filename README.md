# Christoph Pölt

Personal academic site. Static HTML, CSS and one local script, with no build step. GitHub Pages serves the repository root.

## Structure

- `index.html`: home page, in English. The hero is a fitness-landscape drawing. With JavaScript, a click or tap starts a walker.
- `js/landscape.js`: the only script. It draws the landscape on a canvas in the browser and does not send data.
- `impressum.html`: legal notice, in German, for a private person under § 5 DDG
- `datenschutz.html`: short privacy policy, in German, for this site on GitHub Pages
- `css/styles.css`: all styles
- `fonts/`: self-hosted TeX Gyre Pagella (regular, italic, bold, bold italic) as WOFF2, under the GUST Font License (`fonts/GUST-FONT-LICENSE.txt`)
- `favicon.svg`: site icon
- `.nojekyll`: tells GitHub Pages to serve the files as they are, without Jekyll

The type stack is TeX Gyre Pagella, then Palatino Linotype, Palatino, Book Antiqua, and a generic serif. Nothing is loaded from a CDN. There is no analytics. Without JavaScript the page still shows the text, the links and a still landscape drawing.

## Placeholders

Replace these tokens before the contact details and the legal pages are published. Search the repository for the token.

| Token | Replace with | Files |
| --- | --- | --- |
| `EMAIL_PLACEHOLDER` | the public email address | `index.html` (Contact), `impressum.html`, `datenschutz.html` |
| `ADRESSE_PLATZHALTER` | street and number, postcode and city (`Straße Nr., PLZ Ort`) | `impressum.html`, `datenschutz.html` |

The street address from the CV is intentionally not in the repository. The home page names the city (Munich) only.

## Custom domain

Do not add a `CNAME` file yet. `christophpoelt.dev` is not registered. When the domain is ready, add a file named `CNAME` in the repository root whose only line is:

```
christophpoelt.dev
```

Then set that host as the custom domain in the GitHub Pages settings for this repository.

## Publishing

This is a user site (`ChristophPoelt.github.io`). After review, GitHub Pages should publish the root of the `main` branch. Merging to `main` is what makes the site eligible to go live. There is no build command.
