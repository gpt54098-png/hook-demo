# HOOK — static demo of the shop

A static, read-only copy of the customer-facing HOOK storefront, served by GitHub Pages at
https://gpt54098-png.github.io/hook-demo/

## What is real

- The catalogue: 390 pairs from 6 labels, taken from the app's own catalogue (the same rows the live shop renders).
- Prices: the shop's retail price for each pair, computed by the app's own markup rule (30% of supplier price, 50 EGP floor).
- The labels' published size charts, reproduced exactly as each label publishes them (101 pairs carry one).
- Delivery windows and who takes a return back, per label, as the app states them.
- Product photographs: the app's cutouts where they exist, otherwise the label's own photograph from its CDN.

## What is simulated

The bag, the checkout and the order confirmation. They run in the browser only (localStorage). No card is asked
for, nothing is sent to a label, no money moves, and the confirmation says so on its face.

## What is not here

The back office: no admin, no orders, no supplier prices, no cost or margin data. None of it is in this repository.

## How it was built

Static HTML generated from the app's catalogue; one stylesheet and one small script; no framework, no runtime.
Regenerate with `gen.py` against the app's data.
