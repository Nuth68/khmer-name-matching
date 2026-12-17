# T369 — Machine Learning Dataset Statistics (W5-11)

**Generated:** 2026-12-16T10:56:46.185971+00:00  
**Total Split Rows:** 4001 (`train` / `val` / `test`)  
**Cross-Split Entity Overlap:** `train∩val=0`, `train∩test=0`, `val∩test=0`

## 1. Split Summary & Checksums

| Split | Rows | Positive (`1`) | Negative (`0`) | Pos Ratio | Unique Names | SHA-256 (prefix) |
|---|---:|---:|---:|---:|---:|---|
| `train` | 2824 | 1390 | 1434 | 49.22% | 1637 | `58cadca11e83` |
| `val` | 592 | 287 | 305 | 48.48% | 346 | `c9e0d1b80db0` |
| `test` | 585 | 289 | 296 | 49.40% | 333 | `84e35cf0a7ad` |

## 2. Script Pair & Case Type Coverage

| Split | `kh-la` | `kh-kh` | `la-la` | `hard_negative` | `order_or_format` | `transliteration` | `romanisation_variant` | `phonetic_variant` | `easy_negative` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `train` | 1131 | 867 | 826 | 1038 | 569 | 438 | 230 | 153 | 396 |
| `val` | 224 | 187 | 181 | 221 | 121 | 88 | 48 | 30 | 84 |
| `test` | 239 | 171 | 175 | 210 | 109 | 86 | 53 | 41 | 86 |

## 3. Verification Commands

```bash
matching-algorithm/.venv/bin/python data/validate_dataset.py
matching-algorithm/.venv/bin/python data/generate_dataset_stats.py
```
