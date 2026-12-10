# T34 - Baseline Matching Test Report

## Summary
- Generated: 2026-12-10T09:53:48.360681+00:00
- Git commit: `cc8fffaf1ca620a9f329d272a4ec2ec1345995f5`
- Baseline: `matching-algorithm/name_similarity.py::compare_names` (Levenshtein; dictionary-assisted Khmer-Latin only for exact `KHMER_VARIANTS` hit)
- Datasets: `data/samples/fictional_pairs.csv` (156 evaluations = 52 pairs x 3 modes), `data/splits/test.csv` (585 rows as-is)
- Default threshold: 80; sensitivity also reported at [70, 80, 85, 90]
- Uncertain label `-1` excluded from binary P/R/F1/confusion matrix; counted separately.

## Overall Metrics
| Threshold | Total | Excluded -1 | Binary+Unavail | Binary eval | TP | FP | TN | FN | Unavailable | Unavail rate | Precision | Recall | F1 | Acc(excl unavail) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 70 | 741 | 12 | 729 | 729 | 351 | 44 | 318 | 16 | 0 | 0.0000 | 0.8886 | 0.9564 | 0.9213 | 0.9177 |
| 80 | 741 | 12 | 729 | 729 | 346 | 41 | 321 | 21 | 0 | 0.0000 | 0.8941 | 0.9428 | 0.9178 | 0.9150 |
| 85 | 741 | 12 | 729 | 729 | 344 | 40 | 322 | 23 | 0 | 0.0000 | 0.8958 | 0.9373 | 0.9161 | 0.9136 |
| 90 | 741 | 12 | 729 | 729 | 338 | 39 | 323 | 29 | 0 | 0.0000 | 0.8966 | 0.9210 | 0.9086 | 0.9067 |

## Dataset: fictional_pairs
| Mode/Group | Threshold | Total | Excl -1 | TP | FP | TN | FN | Unavail | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| khmer-khmer | 70 | 52 | 4 | 25 | 13 | 9 | 1 | 0 | 0.6579 | 0.9615 | 0.7812 |
| khmer-khmer | 80 | 52 | 4 | 25 | 13 | 9 | 1 | 0 | 0.6579 | 0.9615 | 0.7812 |
| khmer-khmer | 85 | 52 | 4 | 25 | 13 | 9 | 1 | 0 | 0.6579 | 0.9615 | 0.7812 |
| khmer-khmer | 90 | 52 | 4 | 25 | 13 | 9 | 1 | 0 | 0.6579 | 0.9615 | 0.7812 |
| khmer-latin | 70 | 52 | 4 | 24 | 15 | 7 | 2 | 0 | 0.6154 | 0.9231 | 0.7385 |
| khmer-latin | 80 | 52 | 4 | 21 | 13 | 9 | 5 | 0 | 0.6176 | 0.8077 | 0.7000 |
| khmer-latin | 85 | 52 | 4 | 21 | 12 | 10 | 5 | 0 | 0.6364 | 0.8077 | 0.7119 |
| khmer-latin | 90 | 52 | 4 | 18 | 12 | 10 | 8 | 0 | 0.6000 | 0.6923 | 0.6429 |
| latin-latin | 70 | 52 | 4 | 24 | 14 | 8 | 2 | 0 | 0.6316 | 0.9231 | 0.7500 |
| latin-latin | 80 | 52 | 4 | 24 | 14 | 8 | 2 | 0 | 0.6316 | 0.9231 | 0.7500 |
| latin-latin | 85 | 52 | 4 | 24 | 14 | 8 | 2 | 0 | 0.6316 | 0.9231 | 0.7500 |
| latin-latin | 90 | 52 | 4 | 24 | 14 | 8 | 2 | 0 | 0.6316 | 0.9231 | 0.7500 |

### fictional_pairs by case_type (threshold 80)
| case_type | Total | Excl -1 | TP | FP | TN | FN | Unavail | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| diacritic_variant | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| different_family_name | 3 | 0 | 0 | 0 | 3 | 0 | 0 | N/A | N/A | N/A |
| different_given_name | 3 | 0 | 0 | 1 | 2 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| different_given_name_same_dob | 3 | 0 | 0 | 0 | 3 | 0 | 0 | N/A | N/A | N/A |
| different_given_name_same_family | 3 | 0 | 0 | 2 | 1 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| different_person | 30 | 0 | 0 | 18 | 12 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| different_person_conflicting_dob | 3 | 0 | 0 | 3 | 0 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| different_person_different_dob | 6 | 0 | 0 | 3 | 3 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| different_person_similar_name | 6 | 0 | 0 | 6 | 0 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| double_consonant_variant | 3 | 0 | 2 | 0 | 0 | 1 | 0 | 1.0000 | 0.6667 | 0.8000 |
| duplicate_record_same_source | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| exact_duplicate | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| khmer_script_variant | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| khmer_spelling_variant | 3 | 0 | 2 | 0 | 0 | 1 | 0 | 1.0000 | 0.6667 | 0.8000 |
| khmer_spelling_variant_same_docid | 3 | 0 | 2 | 0 | 0 | 1 | 0 | 1.0000 | 0.6667 | 0.8000 |
| missing_dob_docid | 3 | 3 | 0 | 0 | 0 | 0 | 0 | N/A | N/A | N/A |
| missing_middle_name_insufficient_evidence | 3 | 3 | 0 | 0 | 0 | 0 | 0 | N/A | N/A | N/A |
| missing_right_dob_needs_review | 3 | 3 | 0 | 0 | 0 | 0 | 0 | N/A | N/A | N/A |
| missing_vowel_romanization | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| name_order_variant | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| phonetic_variant | 9 | 0 | 8 | 0 | 0 | 1 | 0 | 1.0000 | 0.8889 | 0.9412 |
| possible_typo_missing_ids | 3 | 3 | 0 | 0 | 0 | 0 | 0 | N/A | N/A | N/A |
| romanization_variant | 12 | 0 | 10 | 0 | 0 | 2 | 0 | 1.0000 | 0.8333 | 0.9091 |
| same_docid_missing_contact | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| same_name_different_docid_confirmed_different | 3 | 0 | 0 | 3 | 0 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| same_name_similar_different_gender | 3 | 0 | 0 | 3 | 0 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| same_person | 15 | 0 | 14 | 0 | 0 | 1 | 0 | 1.0000 | 0.9333 | 0.9655 |
| same_person_exact | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| same_person_missing_province_left | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| same_person_normalized | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| similar_name_different_docid_province | 3 | 0 | 0 | 1 | 2 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| transliteration_variant | 3 | 0 | 2 | 0 | 0 | 1 | 0 | 1.0000 | 0.6667 | 0.8000 |

## Dataset: splits_test
| Mode/Group | Threshold | Total | Excl -1 | TP | FP | TN | FN | Unavail | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| as-is | 70 | 585 | 0 | 278 | 2 | 294 | 11 | 0 | 0.9929 | 0.9619 | 0.9772 |
| as-is | 80 | 585 | 0 | 276 | 1 | 295 | 13 | 0 | 0.9964 | 0.9550 | 0.9753 |
| as-is | 85 | 585 | 0 | 274 | 1 | 295 | 15 | 0 | 0.9964 | 0.9481 | 0.9716 |
| as-is | 90 | 585 | 0 | 271 | 0 | 296 | 18 | 0 | 1.0000 | 0.9377 | 0.9679 |

### splits_test by case_type (threshold 80)
| case_type | Total | Excl -1 | TP | FP | TN | FN | Unavail | Precision | Recall | F1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| easy_negative | 86 | 0 | 0 | 0 | 86 | 0 | 0 | N/A | N/A | N/A |
| hard_negative | 210 | 0 | 0 | 1 | 209 | 0 | 0 | 0.0000 | N/A | 0.0000 |
| order_or_format | 109 | 0 | 108 | 0 | 0 | 1 | 0 | 1.0000 | 0.9908 | 0.9954 |
| phonetic_variant | 41 | 0 | 37 | 0 | 0 | 4 | 0 | 1.0000 | 0.9024 | 0.9487 |
| romanisation_variant | 53 | 0 | 53 | 0 | 0 | 0 | 0 | 1.0000 | 1.0000 | 1.0000 |
| transliteration | 86 | 0 | 78 | 0 | 0 | 8 | 0 | 1.0000 | 0.9070 | 0.9512 |

## Mistakes and Unavailable Cases (default threshold 80)
- Total flagged rows: 74 (FP/FN/unavailable/uncertain-excluded)
- FP/FN/unavailable: 62; uncertain excluded: 12

### FP/FN/Unavailable Details
| dataset | pair_id | mode | script | case_type | label | score | method | pred | outcome | name_a | name_b | explanation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fictional_pairs | T53-P004 | khmer-latin | kh-la | transliteration_variant | 1 | 58 | hybrid-xgboost | non_match | FN | ហេង វណ្ណា | Heng Wannar | Hybrid XGBoost similarity is 58% (romanized/normalized edit distance 3 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P007 | latin-latin | la-la | romanization_variant | 1 | 0 | hybrid-xgboost | non_match | FN | Sun Chenda | Sun Chantha | Hybrid XGBoost similarity is 0% (romanized/normalized edit distance 3 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P008 | khmer-latin | kh-la | double_consonant_variant | 1 | 72 | hybrid-xgboost | non_match | FN | វណ្ណ រតនា | Vann Rattana | Hybrid XGBoost similarity is 72% (romanized/normalized edit distance 5 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P014 | khmer-latin | kh-la | romanization_variant | 1 | 6 | hybrid-xgboost | non_match | FN | កញ្ញា ទេពី | Kanha Tepy | Hybrid XGBoost similarity is 6% (romanized/normalized edit distance 7 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P016 | khmer-latin | kh-la | phonetic_variant | 1 | 78 | hybrid-xgboost | non_match | FN | ស្រីមុំ វច្ឆនា | Sreymom Wachana | Hybrid XGBoost similarity is 78% (romanized/normalized edit distance 6 over 17 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P017 | khmer-latin | kh-la | same_person | 1 | 79 | hybrid-xgboost | non_match | FN | ម៉េង កក្កដា | Meng Kakada | Hybrid XGBoost similarity is 79% (romanized/normalized edit distance 2 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P022 | latin-latin | la-la | same_name_similar_different_gender | 0 | 100 | hybrid-xgboost | match | FP | Chan Sophea | Chan Sopheap | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P022 | khmer-khmer | kh-kh | same_name_similar_different_gender | 0 | 100 | hybrid-xgboost | match | FP | ចាន់ សុភា | ចាន់ សុភាព | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P022 | khmer-latin | kh-la | same_name_similar_different_gender | 0 | 92 | dictionary-assisted Levenshtein | match | FP | ចាន់ សុភា | Chan Sopheap | Best dictionary match: "Chan Sophea" (mock-reference). Levenshtein distance is 1 edit(s) over 12 Unicode code points; similarity is 92%. Verify this candidate a |
| fictional_pairs | T53-P024 | latin-latin | la-la | different_person_conflicting_dob | 0 | 100 | hybrid-xgboost | match | FP | Heng Vanna | Heng Vannah | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P024 | khmer-khmer | kh-kh | different_person_conflicting_dob | 0 | 100 | hybrid-xgboost | match | FP | ហេង វណ្ណា | ហេង វណ្ណះ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P024 | khmer-latin | kh-la | different_person_conflicting_dob | 0 | 100 | hybrid-xgboost | match | FP | ហេង វណ្ណា | Heng Vannah | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 2 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P025 | khmer-khmer | kh-kh | similar_name_different_docid_province | 0 | 100 | hybrid-xgboost | match | FP | ជា មករា | ជា មករ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 2 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P027 | khmer-khmer | kh-kh | different_person | 0 | 99 | hybrid-xgboost | match | FP | ស៊ុន ចន្ទា | ស៊ុន ចន្ទូ | Hybrid XGBoost similarity is 99% (romanized/normalized edit distance 2 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P029 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Rith Samnang | Rithy Samnang | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P029 | khmer-khmer | kh-kh | different_person | 0 | 100 | hybrid-xgboost | match | FP | រិទ្ធ សំណាង | រិទ្ធី សំណាង | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 14 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P029 | khmer-latin | kh-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | រិទ្ធ សំណាង | Rithy Samnang | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 2 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P030 | khmer-latin | kh-la | different_given_name | 0 | 98 | hybrid-xgboost | match | FP | ដារ៉ា វិសាល | Darin Visal | Hybrid XGBoost similarity is 98% (romanized/normalized edit distance 2 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P031 | latin-latin | la-la | different_person | 0 | 96 | hybrid-xgboost | match | FP | Sopheak Bunthan | Sopheak Bunthy | Hybrid XGBoost similarity is 96% (romanized/normalized edit distance 2 over 15 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P031 | khmer-latin | kh-la | different_person | 0 | 82 | hybrid-xgboost | match | FP | សុភក្ត្រ ប៊ុនថាន | Sopheak Bunthy | Hybrid XGBoost similarity is 82% (romanized/normalized edit distance 5 over 15 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P032 | latin-latin | la-la | different_person_similar_name | 0 | 95 | hybrid-xgboost | match | FP | Neary Sokha | Nary Sokha | Hybrid XGBoost similarity is 95% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P032 | khmer-khmer | kh-kh | different_person_similar_name | 0 | 93 | hybrid-xgboost | match | FP | នារី សុខា | ណារី សុខា | Hybrid XGBoost similarity is 93% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P032 | khmer-latin | kh-la | different_person_similar_name | 0 | 95 | hybrid-xgboost | match | FP | នារី សុខា | Nary Sokha | Hybrid XGBoost similarity is 95% (romanized/normalized edit distance 2 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P034 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Kanha Tepi | Kanha Tep | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P035 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Visal Piseth | Visa Piseth | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P035 | khmer-khmer | kh-kh | different_person | 0 | 100 | hybrid-xgboost | match | FP | វិសាល ពិសិដ្ឋ | វិសា ពិសិដ្ឋ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P035 | khmer-latin | kh-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | វិសាល ពិសិដ្ឋ | Visa Piseth | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 2 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P036 | latin-latin | la-la | different_person_different_dob | 0 | 100 | hybrid-xgboost | match | FP | Sreymom Vachana | Sreymom Vachana | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 15 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P036 | khmer-khmer | kh-kh | different_person_different_dob | 0 | 100 | hybrid-xgboost | match | FP | ស្រីមុំ វច្ឆនា | ស្រីម៉ុម វចនា | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 3 over 17 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P036 | khmer-latin | kh-la | different_person_different_dob | 0 | 96 | hybrid-xgboost | match | FP | ស្រីមុំ វច្ឆនា | Sreymom Vachana | Hybrid XGBoost similarity is 96% (romanized/normalized edit distance 5 over 17 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P037 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Meng Kakada | Meng Kakda | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P037 | khmer-khmer | kh-kh | different_person | 0 | 100 | hybrid-xgboost | match | FP | ម៉េង កក្កដា | ម៉េង កក្ដា | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P038 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Vuthea Narin | Vuthea Narith | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 2 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P038 | khmer-khmer | kh-kh | different_person | 0 | 100 | hybrid-xgboost | match | FP | វុត្ថា ណារិន | វុត្ថា ណារីត | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P038 | khmer-latin | kh-la | different_person | 0 | 93 | hybrid-xgboost | match | FP | វុត្ថា ណារិន | Vuthea Narith | Hybrid XGBoost similarity is 93% (romanized/normalized edit distance 4 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P039 | latin-latin | la-la | different_person | 0 | 100 | hybrid-xgboost | match | FP | Leakena Seha | Leakna Seha | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P039 | khmer-khmer | kh-kh | different_person | 0 | 100 | hybrid-xgboost | match | FP | លក្ខិណា សីហា | លក្ខណា សីហៈ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P039 | khmer-latin | kh-la | different_person | 0 | 96 | hybrid-xgboost | match | FP | លក្ខិណា សីហា | Leakna Seha | Hybrid XGBoost similarity is 96% (romanized/normalized edit distance 5 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P040 | latin-latin | la-la | different_person_similar_name | 0 | 100 | hybrid-xgboost | match | FP | Bopha Rithy | Bopha Rith | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P040 | khmer-khmer | kh-kh | different_person_similar_name | 0 | 100 | hybrid-xgboost | match | FP | បុប្ផា រិទ្ធី | បុប្ផា រិទ្ធ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P040 | khmer-latin | kh-la | different_person_similar_name | 0 | 98 | hybrid-xgboost | match | FP | បុប្ផា រិទ្ធី | Bopha Rith | Hybrid XGBoost similarity is 98% (romanized/normalized edit distance 3 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P045 | khmer-khmer | kh-kh | khmer_spelling_variant_same_docid | 1 | 1 | hybrid-xgboost | non_match | FN | ជា មករា | ជា ម៉ាការ៉ា | Hybrid XGBoost similarity is 1% (romanized/normalized edit distance 3 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P047 | latin-latin | la-la | khmer_spelling_variant | 1 | 0 | hybrid-xgboost | non_match | FN | Sun Chenda | Sun Chantha | Hybrid XGBoost similarity is 0% (romanized/normalized edit distance 3 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P050 | latin-latin | la-la | different_given_name_same_family | 0 | 90 | hybrid-xgboost | match | FP | Dara Visal | Tara Visal | Hybrid XGBoost similarity is 90% (romanized/normalized edit distance 1 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P050 | khmer-latin | kh-la | different_given_name_same_family | 0 | 91 | hybrid-xgboost | match | FP | ដារ៉ា វិសាល | Tara Visal | Hybrid XGBoost similarity is 91% (romanized/normalized edit distance 1 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P052 | latin-latin | la-la | same_name_different_docid_confirmed_different | 0 | 100 | hybrid-xgboost | match | FP | Neary Sokha | Neary Sokha | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P052 | khmer-khmer | kh-kh | same_name_different_docid_confirmed_different | 0 | 100 | hybrid-xgboost | match | FP | នារី សុខា | នារី សុខា | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P052 | khmer-latin | kh-la | same_name_different_docid_confirmed_different | 0 | 97 | hybrid-xgboost | match | FP | នារី សុខា | Neary Sokha | Hybrid XGBoost similarity is 97% (romanized/normalized edit distance 1 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03359 | as-is | kh-la | transliteration | 1 | 58 | hybrid-xgboost | non_match | FN | នរោត្តម នរិន្រ្ទពង្ស | Norodom Narindrapong | Hybrid XGBoost similarity is 58% (romanized/normalized edit distance 9 over 20 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03365 | as-is | kh-la | transliteration | 1 | 51 | hybrid-xgboost | non_match | FN | នឹម ច័ន្ទតារា | Nim Chantarā | Hybrid XGBoost similarity is 51% (romanized/normalized edit distance 6 over 14 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03367 | as-is | kh-la | phonetic_variant | 1 | 47 | hybrid-xgboost | non_match | FN | នឹម ច័ន្ទតារា | Nim Channtarā | Hybrid XGBoost similarity is 47% (romanized/normalized edit distance 6 over 14 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03386 | as-is | kh-la | transliteration | 1 | 63 | hybrid-xgboost | non_match | FN | សោ ភឹម | So Phim | Hybrid XGBoost similarity is 63% (romanized/normalized edit distance 2 over 8 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| splits_test | P03393 | as-is | kh-la | transliteration | 1 | 1 | hybrid-xgboost | non_match | FN | ប៉ង់ សុគន្ធវឌ្ឍនា | Vatana Pang | Hybrid XGBoost similarity is 1% (romanized/normalized edit distance 16 over 18 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03395 | as-is | kh-la | phonetic_variant | 1 | 1 | hybrid-xgboost | non_match | FN | ប៉ង់ សុគន្ធវឌ្ឍនា | Pang Vatana | Hybrid XGBoost similarity is 1% (romanized/normalized edit distance 11 over 18 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03431 | as-is | kh-kh | order_or_format | 1 | 65 | hybrid-xgboost | non_match | FN | អុី ឡុង | អីុ ឡុង | Hybrid XGBoost similarity is 65% (romanized/normalized edit distance 2 over 8 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| splits_test | P03436 | as-is | kh-la | transliteration | 1 | 62 | hybrid-xgboost | non_match | FN | លឹម គិមយ៉ា | Lim Kimya | Hybrid XGBoost similarity is 62% (romanized/normalized edit distance 2 over 10 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03520 | as-is | kh-la | transliteration | 1 | 57 | hybrid-xgboost | non_match | FN | ពេជ ច័ន្ទមុនី | Pich Chanmony | Hybrid XGBoost similarity is 57% (romanized/normalized edit distance 5 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03550 | as-is | kh-la | transliteration | 1 | 76 | hybrid-xgboost | non_match | FN | អ៊ឹង កន្ថាផាវី | Ing Kantha PHAVI | Hybrid XGBoost similarity is 76% (romanized/normalized edit distance 5 over 16 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| splits_test | P03570 | as-is | kh-la | hard_negative | 0 | 86 | hybrid-xgboost | match | FP | ចាន់ ណាក់ | Chan Nora | Hybrid XGBoost similarity is 86% (romanized/normalized edit distance 3 over 9 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| splits_test | P03619 | as-is | kh-la | transliteration | 1 | 8 | hybrid-xgboost | non_match | FN | ប្រាក់ មុន្នីឧត្តម | Prak Mony Udom | Hybrid XGBoost similarity is 8% (romanized/normalized edit distance 7 over 14 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| splits_test | P03652 | as-is | kh-la | phonetic_variant | 1 | 77 | hybrid-xgboost | non_match | FN | យឹម លាត | Yim Let | Hybrid XGBoost similarity is 77% (romanized/normalized edit distance 3 over 9 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| splits_test | P03839 | as-is | kh-la | phonetic_variant | 1 | 41 | hybrid-xgboost | non_match | FN | វីរៈ តារា | Dara Virak | Hybrid XGBoost similarity is 41% (romanized/normalized edit distance 7 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |

### Uncertain (-1) Cases (excluded from binary metrics)
| dataset | pair_id | mode | script | case_type | score | method | pred | name_a | name_b | explanation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fictional_pairs | T53-P041 | latin-latin | la-la | missing_middle_name_insufficient_evidence | 1 | hybrid-xgboost | non_match | Sok Chandara | Sok Dara | Hybrid XGBoost similarity is 1% (romanized/normalized edit distance 4 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P041 | khmer-khmer | kh-kh | missing_middle_name_insufficient_evidence | 1 | hybrid-xgboost | non_match | សុខ ចាន់ដារ៉ា | សុខ ដារ៉ា | Hybrid XGBoost similarity is 1% (romanized/normalized edit distance 4 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and token |
| fictional_pairs | T53-P041 | khmer-latin | kh-la | missing_middle_name_insufficient_evidence | 39 | hybrid-xgboost | non_match | សុខ ចាន់ដារ៉ា | Sok Dara | Hybrid XGBoost similarity is 39% (romanized/normalized edit distance 5 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P042 | latin-latin | la-la | missing_dob_docid | 100 | hybrid-xgboost | match | Chan Sophea | Chan Sophea | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P042 | khmer-khmer | kh-kh | missing_dob_docid | 100 | hybrid-xgboost | match | ចាន់ សុភា | ចាន់ សុភា | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P042 | khmer-latin | kh-la | missing_dob_docid | 100 | dictionary-assisted Levenshtein | match | ចាន់ សុភា | Chan Sophea | Best dictionary match: "Chan Sophea" (mock-reference). Levenshtein distance is 0 edit(s) over 11 Unicode code points; similarity is 100%. Verify this candidate  |
| fictional_pairs | T53-P043 | latin-latin | la-la | possible_typo_missing_ids | 97 | hybrid-xgboost | match | Ly Sreypich | Ly Sreypej | Hybrid XGBoost similarity is 97% (romanized/normalized edit distance 3 over 11 chars). This score combines Khmer normalization, romanization, phonetic, and toke |
| fictional_pairs | T53-P043 | khmer-khmer | kh-kh | possible_typo_missing_ids | 100 | hybrid-xgboost | match | លី ស្រីពេជ្រ | លី ស្រីពេជ | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P043 | khmer-latin | kh-la | possible_typo_missing_ids | 73 | dictionary-assisted Levenshtein | non_match | លី ស្រីពេជ្រ | Ly Sreypej | Best dictionary match: "Ly Sreypich" (mock-reference). Levenshtein distance is 3 edit(s) over 11 Unicode code points; similarity is 73%. Verify this candidate a |
| fictional_pairs | T53-P049 | latin-latin | la-la | missing_right_dob_needs_review | 100 | hybrid-xgboost | match | Rith Samnang | Rith Samnang | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 12 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P049 | khmer-khmer | kh-kh | missing_right_dob_needs_review | 100 | hybrid-xgboost | match | រិទ្ធ សំណាង | រិទ្ធ សំណាង | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 0 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |
| fictional_pairs | T53-P049 | khmer-latin | kh-la | missing_right_dob_needs_review | 100 | hybrid-xgboost | match | រិទ្ធ សំណាង | Rith Samnang | Hybrid XGBoost similarity is 100% (romanized/normalized edit distance 1 over 13 chars). This score combines Khmer normalization, romanization, phonetic, and tok |

## Limitations
- **Small dictionary for cross-script**: Khmer-Latin scoring only works for exact `KHMER_VARIANTS` hits (3 entries). Most cross-script pairs return `score=None` (unavailable), inflating unavailability and hiding potential matches/mismatches.
- **Character-level only**: Normalized Levenshtein measures edit distance, not phonetic similarity, romanization conventions, or Khmer script/phonology; valid romanization variants can be under-scored.
- **No identity attributes**: Baseline ignores DOB, gender, province, doc ID, phone, and source; it cannot resolve same-name-different-person or different-name-same-person identity cases.
- **No hard rules/conflict handling**: Conflicting strong identifiers (e.g., different doc IDs) are not enforced; uncertain cases need adjudication workflow.
- **Threshold sensitivity**: Fixed threshold changes FP/FN tradeoff; no calibrated confidence model.
- **Dataset limitations**: Fictional/synthetic small sample; split test schema differs (name_a/name_b/case_type). Not representative of real-world noise, OCR errors, or full Khmer name distribution.
- **Uncertain labels**: `-1` excluded from binary metrics; production needs review queue/adjudication policy.
- **Explainability is baseline-level**: Explanation reports edit distance/dictionary variant, not identity evidence; UI/API must not present as identity confirmation.

## Next Steps
- Expand reviewed Khmer-Latin romanization dictionary and add fuzzy/phonetic romanization candidate generation.
- Add Khmer-specific normalization (script order/diacritics/spacing), phonetic encoding, and transliteration model.
- Build hybrid scorer: name similarity + attribute agreement/conflict rules + calibrated threshold.
- Evaluate on larger labeled real/authorized benchmark with fixed splits and error analysis by case type.
- Add `unavailable`/`uncertain` handling in API/UI and persist evaluation artifacts in CI.
