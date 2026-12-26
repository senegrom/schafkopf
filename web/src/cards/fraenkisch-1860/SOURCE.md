# Fränkisch 1860

- **Who:** the Franconian pattern as Georg Martin Neumann printed it, card maker in Würzburg, who died in 1869
  ([International Playing-Card Society, pattern sheet 83](https://i-p-c-s.org/pattern/franconian.html)). The year 1860 stands on the shield of the
  Gras-König.
- **Where from:** 32 scans of the pack in the collection of Dr. Jürgen Kranich, Inv.-Nr. K 278, on Wikimedia Commons:
  <https://commons.wikimedia.org/wiki/Special:PrefixIndex?prefix=SPKW-Q9072&namespace=6>, fetched on 26 December 2026.
- **Licence:** public domain. On the page of each file, for example
  <https://commons.wikimedia.org/wiki/File:SPKW-Q9072-K278-1-03-dt-eichel-ober.jpg>, stood on that day:

  > This work is in the public domain in its country of origin and other countries and areas where the copyright term is the author's life plus 100 years
  > or fewer.

  > This file has been identified as being free of known restrictions under copyright law, including all related and neighboring rights.

- **The scans:** in Germany a reproduction of a picture in the public domain gets no right of its own
  ([section 68 UrhG](https://www.gesetze-im-internet.de/urhg/__68.html)).
- **What was changed:** cut out and straightened, the paper made white, the pictures made smaller. In `figures.webp` the sign beside a figure is
  painted over, and `signs.webp` has one sign of each suit, cut out along its outline.

To make the three pictures again, fetch the scans, 500 points wide and under their own names, and run the script beside this file:

```sh
for card in 1-01-dt-eichel-daus 1-02-dt-eichel-koenig 1-03-dt-eichel-ober 1-04-dt-eichel-unter 1-05-dt-eichel-10 1-06-dt-eichel-9 1-07-dt-eichel-8 \
    1-08-dt-eichel-7 2-01-dt-gruen-daus 2-02-dt-gruen-koenig 2-03-dt-gruen-ober 2-04-dt-gruen-unter 2-05-dt-gruen-10 2-06-dt-gruen-9 2-07-dt-gruen-8 \
    2-08-dt-gruen-7 3-01-dt-herz-daus 3-02-dt-herz-koenig 3-03-dt-herz-ober 3-04-dt-herz-unter 3-05-dt-herz-10 3-06-dt-herz-9 3-07-dt-herz-8 \
    3-08-dt-herz-7 4-01-dt-schellen-daus 4-02-dt-schellen-koenig 4-03-dt-schellen-ober 4-04-dt-schellen-unter 4-05-dt-schellen-10 4-06-dt-schellen-9 \
    4-07-dt-schellen-8 4-08-dt-schellen-7; do
  curl --location --create-dirs --output "scans/SPKW-Q9072-K278-$card.jpg" "https://commons.wikimedia.org/wiki/Special:FilePath/SPKW-Q9072-K278-$card.jpg?width=500"
  sleep 2
done
python sheets.py scans
```
