# Bangladesh Crop Variety Explorer

A static website (no server code) that shows release details, pedigree, season-wise
performance and special traits for crop varieties and other innovations in Bangladesh.
Choose a crop, then CGIAR or non-CGIAR, then a variety.

The data come from the `BD_innovation_latest` sheet of the Bangladesh stocktake workbook
(draft). Fields with no information in the sheet are left blank.

## Updating the data

1. Edit the Excel workbook (keep the column layout of `BD_innovation_latest`).
2. From this folder run:

   ```
   python tools/build_data.py "path\to\Bangladesh_Stocktake....xlsx"
   ```

   With no path it uses the newest `Bangladesh_Stocktake*.xlsx` in the folder above this one.
   It rewrites `assets/data.js` and prints the CGIAR / non-CGIAR count for each crop.
3. Commit and push. GitHub Pages republishes in a minute or two.

The workbook itself is not part of this repository; only the fields the site shows are
copied into `assets/data.js`.

## CGIAR rule

A row is **CGIAR** when the sheet's column AK (`CGIAR/Name of the institute`) names a
CGIAR centre (IRRI, CIMMYT, CIP, ICRISAT, ICARDA, WorldFish, IWMI, AfricaRice,
HarvestPlus, ...). It is **non-CGIAR** when AK is blank, starts with "No ...", or says there
was no CGIAR genetic contribution. Individual rows can be flipped in the `OVERRIDES`
dictionary in `tools/build_data.py`.

## Files

- `index.html`, `assets/style.css`, `assets/app.js`: the site
- `assets/data.js`: generated data (do not edit by hand)
- `tools/build_data.py`: Excel to `data.js` converter (needs Python with `openpyxl`)
