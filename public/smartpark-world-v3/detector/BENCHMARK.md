# SmartPark detector v3.5 | Accuracy report

## Updated test results

The same v3.5 code found 3,193 of 3,589 manually labeled space centers across 46 lots. Precision was 95.51%, recall was 88.97% and F1 was 92.12%. On the latest 10 lots alone, it found 491 of 586, with 92.99% precision, 83.79% recall and 88.15% F1. In Aachen, the screening step withheld the entire draft. Keep manual review available even when the result is empty.

Scores cover selected rows, with a one-meter matching tolerance. The earlier 36 include 27 lots used to refine the filter. Some controls were also used in development. These numbers cannot establish a worldwide rate, whole-lot coverage or live occupancy. The original 36-lot report follows below.

## Earlier 36-lot comparison

**Use as an editable draft.** The primary run found 2,702 of 3,003 reference spaces, just below the 90% recall threshold. It needed 2,703 matches to pass. The larger-export repeat found 2,744. Neither run meets the target on every lot.

## What changed

The detector uses neighboring spaces to correct small placement errors and checks the shared painted line of opposing rows on coarse images. It rejects moves outside the source, the selected boundary or into neighboring spaces. The worker checks for repeated roof details and weak support on nearly uniform surfaces. A second check looks for paired bays and a break in the markings across an aisle before withholding ambiguous rows. This helps avoid hiding an entire lot of cars or empty spaces. The postprocessing does not generate an extra space by extending a grid.

## What we measured

We evaluated 67 distinct areas. The 36 marked lots were in the US, France, Germany and Spain. Another 24 photos had no visible parking spaces. Seven had uncertain markings and are shown separately. Dutch and Swiss photos were controls or unscored. Labels describe selected visible strips within lots. The test measures whether individual space centers are in the right place. It cannot establish whole-lot coverage, occupancy, legality, polygon accuracy or global performance.

The first 53 photos include 27 marked lots outside Michigan. The initial run used a frozen detector and labels. Those results informed a change to the surface filter. We kept the labels, scores and initial filter for comparison. The final version was fixed before evaluating 14 additional Oakland County photos, including nine marked lots. The latter group is a fresh check of this version on a familiar imagery source. The pooled score mixes development and fresh data.

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| First 27 · v3.4 | 27 | 2,097 | 1,760 | 337 | 95 | 94.88% | 83.93% | 89.07% |
| First 27 · initial v3.5 | 27 | 2,097 | 1,767 | 330 | 88 | 95.26% | 84.26% | 89.42% |
| First 27 · final v3.5 | 27 | 2,097 | 1,874 | 223 | 88 | 95.51% | 89.37% | 92.34% |
| New Michigan · v3.4 | 9 | 906 | 828 | 78 | 25 | 97.07% | 91.39% | 94.14% |
| New Michigan · final v3.5 | 9 | 906 | 828 | 78 | 25 | 97.07% | 91.39% | 94.14% |
| All 36 · v3.4 | 36 | 3,003 | 2,588 | 415 | 120 | 95.57% | 86.18% | 90.63% |
| All 36 · final v3.5 | 36 | 3,003 | 2,702 | 301 | 113 | 95.99% | 89.98% | 92.88% |
| All 36 · v3.5 with larger US exports | 36 | 3,003 | 2,744 | 259 | 99 | 96.52% | 91.38% | 93.88% |

The two primary v3.5 groups had the same image inputs as v3.4. The final detector matched 114 more spaces and placed seven fewer wrong boxes inside the scored strips on these images. At Lille Airport, the filter recovered 107 of 108 spaces. The remaining seven extra matches across all 36 lots came from the alignment changes in aggregate. Performance on the nine new Michigan lots was the same for v3.4 and v3.5. The primary run met 90% precision, recall and F1 on 26 of 36 lots. 22 exceeded 95% on all three. In the larger-export repeat, the counts were 27 and 24 respectively. Precision is undefined on marked lots with no predictions and recall is zero. Such lots fail the threshold.

## Different image sizes

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| US outside Michigan · 60 cm/px | 16 | 1,365 | 1,234 | 131 | 61 | 95.29% | 90.40% | 92.78% |
| US outside Michigan · 20 cm/px | 16 | 1,365 | 1,276 | 89 | 47 | 96.45% | 93.48% | 94.94% |
| Michigan · 60 cm/px | 9 | 906 | 763 | 143 | 40 | 95.02% | 84.22% | 89.29% |
| Michigan · 14 cm/px | 9 | 906 | 828 | 78 | 25 | 97.07% | 91.39% | 94.14% |

The 16 NAIP locations have two separate exports from the imagery provider covering identical geographic bounds. Larger exports can change interpolation and compression even if no new detail exists. The initial filter hid both Austell and Doswell on the larger exports. After the change, the 16-lot result rose from 95.04% precision, 65.93% recall and 77.85% F1 to 96.45% precision, 93.48% recall and 94.94% F1. These are development results. The 36-lot larger-export comparison uses every one of the 16 larger exports, leaves the other 20 photos unchanged and never selects a result by lot score. No extra lots are counted. The map does not automatically upgrade provider resolution.

Michigan has a separate 14 cm versus 60 cm comparison on the same county imagery. The finer input matched 65 more marked spaces. In a rejected experiment, increasing the multiscale limit from 19 to 23 pixels per nominal space lowered the Michigan total to 812 matches and increased extras to 33. That change is excluded from the integration files.

## Marked lots by country, first group only

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 | Minimum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| France | 5 | 382 | 373 | 9 | 5 | 98.68% | 97.64% | 98.16% | Over 95% |
| Germany | 4 | 193 | 161 | 32 | 16 | 90.96% | 83.42% | 87.03% | Below 90% |
| Spain | 2 | 157 | 106 | 51 | 6 | 94.64% | 67.52% | 78.81% | Below 90% |
| United States | 16 | 1,365 | 1,234 | 131 | 61 | 95.29% | 90.40% | 92.78% | Pass |

## Fresh Michigan check

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 | Minimum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| farmington | 1 | 71 | 68 | 3 | 0 | 100.00% | 95.77% | 97.84% | Over 95% |
| lakeOrionSouth | 1 | 128 | 127 | 1 | 1 | 99.22% | 99.22% | 99.22% | Over 95% |
| oakPark | 1 | 80 | 29 | 51 | 2 | 93.55% | 36.25% | 52.25% | Below 90% |
| rochesterHills | 1 | 96 | 96 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| troyEast | 1 | 80 | 78 | 2 | 2 | 97.50% | 97.50% | 97.50% | Over 95% |
| walledLake | 1 | 148 | 129 | 19 | 19 | 87.16% | 87.16% | 87.16% | Below 90% |
| westBloomfield | 1 | 125 | 124 | 1 | 0 | 100.00% | 99.20% | 99.60% | Over 95% |
| wixom | 1 | 58 | 57 | 1 | 1 | 98.28% | 98.28% | 98.28% | Over 95% |
| commerceEast | 1 | 120 | 120 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |

## First 27 lots, after tuning

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 | Minimum |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| parcExpoParis | 1 | 92 | 87 | 5 | 5 | 94.57% | 94.57% | 94.57% | Pass |
| lilleAirport | 1 | 108 | 107 | 1 | 0 | 100.00% | 99.07% | 99.53% | Over 95% |
| beauvais | 1 | 27 | 27 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| caenAir | 1 | 134 | 132 | 2 | 0 | 100.00% | 98.51% | 99.25% | Over 95% |
| paderbornAir | 1 | 52 | 34 | 18 | 16 | 68.00% | 65.38% | 66.67% | Below 90% |
| kolnAir | 1 | 92 | 90 | 2 | 0 | 100.00% | 97.83% | 98.90% | Over 95% |
| strasbourgAir | 1 | 21 | 20 | 1 | 0 | 100.00% | 95.24% | 97.56% | Over 95% |
| munsterAir | 1 | 31 | 20 | 11 | 0 | 100.00% | 64.52% | 78.43% | Below 90% |
| dortmundAir | 1 | 18 | 17 | 1 | 0 | 100.00% | 94.44% | 97.14% | Pass |
| portAventura | 1 | 51 | 23 | 28 | 6 | 79.31% | 45.10% | 57.50% | Below 90% |
| warnerPark | 1 | 106 | 83 | 23 | 0 | 100.00% | 78.30% | 87.83% | Below 90% |
| pittsburghAirport | 1 | 194 | 180 | 14 | 8 | 95.74% | 92.78% | 94.24% | Pass |
| sandusky | 1 | 46 | 45 | 1 | 1 | 97.83% | 97.83% | 97.83% | Over 95% |
| mason | 1 | 72 | 69 | 3 | 3 | 95.83% | 95.83% | 95.83% | Over 95% |
| tampaPark | 1 | 102 | 97 | 5 | 5 | 95.10% | 95.10% | 95.10% | Over 95% |
| epcot | 1 | 24 | 0 | 24 | 0 | — | 0.00% | 0.00% | Undefined |
| oaklandArena | 1 | 154 | 87 | 67 | 39 | 69.05% | 56.49% | 62.14% | Below 90% |
| chicagoStadium | 1 | 26 | 25 | 1 | 0 | 100.00% | 96.15% | 98.04% | Over 95% |
| austell | 1 | 160 | 159 | 1 | 0 | 100.00% | 99.38% | 99.69% | Over 95% |
| doswell | 1 | 216 | 216 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| jacksonNJ | 1 | 64 | 57 | 7 | 3 | 95.00% | 89.06% | 91.94% | Below 90% |
| lincolnEast | 1 | 86 | 86 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| grandForks | 1 | 158 | 154 | 4 | 0 | 100.00% | 97.47% | 98.72% | Over 95% |
| boise | 1 | 24 | 21 | 3 | 2 | 91.30% | 87.50% | 89.36% | Below 90% |
| hershey | 1 | 21 | 21 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| harrisonburg | 1 | 4 | 4 | 0 | 0 | 100.00% | 100.00% | 100.00% | Over 95% |
| wichitaKS | 1 | 14 | 13 | 1 | 0 | 100.00% | 92.86% | 96.30% | Pass |

## False alarms

We counted all visible boxes on empty controls. On the first 20 control photos, v3.4 and the initial v3.5 worker showed 166 boxes across three images. The revised worker showed zero on those same controls. In Michigan, both versions returned six boxes in Franklin and one in Milford at the finer resolution. The coarser Michigan exports had zero control detections. Across the 24 controls, 22 were clean on the primary run. Adding the seven control boxes to the primary precision denominator yields 95.75%. The seven ambiguous photos and predictions outside the marked strips on positive photos remain excluded. Review the entire crop, mask roads, trees, roofs, islands and striped access areas, and preserve verified edits.

## Placement and limits

We marked the two end dividers at estimated mid-depth, counted spaces between them and interpolated centers at half-step intervals. Larger US exports aided manual marking. Labels and crop bounds were locked before scoring each group. We used identical references for all versions and sizes within each group. The 1 m distance rule uses physical scale from image bounds. A prediction is scored when its center falls within any marked strip, extending 2.4 m to each side of its midline. Maximum-cardinality one-to-one matching prevents duplicate credit. A displaced box can be both a miss and an extra. Precision divides matches by scored predictions, recall divides matches by references, and F1 is their harmonic mean. Totals pool counts before division. Thresholds use unrounded values. The median error of matched centers was 0.29 m. That is conditional on matching and cannot certify absolute coordinates.

The largest failures include Oakland Arena in California, faded markings in Oak Park, angled rows in Spain and a complete miss on 24 spaces at Epcot. The references are visual estimates, especially uncertain on long rows, double stripes, diagonals, full lots and faded paint. A second independent annotation or field survey is needed for a deployment decision. The test is geographically limited and deliberately samples visible rows. It is unsuitable for a claim of 95% worldwide accuracy.

## Regression checks on previously seen photos

| Sample | Lots | Marked | Matched | Missed | Extra | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Earlier 33 · v3.4 | 33 | 2,216 | 1,366 | 850 | 652 | 67.69% | 61.64% | 64.53% |
| Earlier 33 · initial v3.5 | 33 | 2,216 | 1,388 | 828 | 632 | 68.71% | 62.64% | 65.53% |
| Older 58 · v3.4 core | 58 | 4,437 | 3,879 | 558 | 394 | 90.78% | 87.42% | 89.07% |
| Older 58 · v3.5 core | 58 | 4,437 | 3,891 | 546 | 389 | 90.91% | 87.69% | 89.27% |

The earlier 33 used the first v3.5 filter. Their references include known offsets. On the older 58, the final screen replay held no marked lot and withheld 104 candidates across 36 controls. The legacy Michigan eight-photo core check returned 599 of 611 references with 20 extra boxes. The Rochester subset had 30 of 30 and three extras. The Farmington Hills mosque core check returned 89 of 89 with one extra at 14 cm/px and 88 of 89 with one extra at 10 cm/px. Prior tests have different sampling and labeling methods. They do not enter the 36-lot totals.

See evaluation/v35 in the full package for the offline photo review, Scores.csv, provenance and reproduction scripts. The integration archive omits all imagery and evaluation assets.
