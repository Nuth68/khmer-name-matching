"""Local multilingual column classification for the identity importer."""

from __future__ import annotations

from collections import Counter
from pathlib import Path
from threading import Lock
import json
import os
import re
import unicodedata as ud

import numpy as np

MODEL_ID = "BAAI/bge-m3"
MODEL_REVISION = "5617a9f61b028005a4858fdac845db406aefb181"
SCORING_VERSION = 2
NAME_FIELDS = frozenset({"name", "khmer_name", "latin_name", "first_name", "last_name", "alternative_name"})
FULL_NAME_FIELDS = frozenset({"name", "khmer_name", "latin_name"})
REFERENCES = {
    "name": ("Full personal name, first name and surname of a person", "Nom complet, nom et prénom d’une personne", "ឈ្មោះពេញ គោត្តនាម និងនាម"),
    "khmer_name": ("Personal full name written in the Khmer script", "Nom complet en caractères khmers", "ឈ្មោះជាភាសាខ្មែរ"),
    "latin_name": ("Romanized or Latin-script personal full name", "Nom complet en alphabet latin", "ឈ្មោះជាអក្សរឡាតាំង"),
    "first_name": ("Given name, personal first name", "Prénom, prénom usuel", "នាមខ្លួន"),
    "last_name": ("Surname, family name, last name", "Nom de famille, patronyme", "នាមត្រកូល គោត្តនាម"),
    "alternative_name": ("Alternative personal name, alias, nickname, former or maiden name", "Pseudonyme, surnom, autre nom ou nom de naissance", "ឈ្មោះហៅក្រៅ ឈ្មោះផ្សេង"),
    "external_ref": ("Unique record identifier, student number or identity code", "Identifiant, matricule, numéro de dossier", "លេខសម្គាល់ លេខកូដសិស្ស"),
    "date_of_birth": ("Date of birth, birthday, YYYY-MM-DD", "Date de naissance, jour mois année", "ថ្ងៃខែឆ្នាំកំណើត"),
    "gender": ("Gender or sex of a person, male female other", "Sexe ou genre, masculin féminin", "ភេទ ប្រុស ស្រី"),
    "address": ("Postal or street address, village, commune, province, location", "Adresse postale, rue, commune, ville", "អាសយដ្ឋាន ភូមិ ឃុំ ខេត្ត"),
    "description": ("Description, free text remarks, comments, notes", "Description, commentaires, remarques, observations", "ការពិពណ៌នា កំណត់ចំណាំ"),
    "other": ("Organization, school, company, product, job title, email, phone number or unrelated data", "Établissement, entreprise, école, produit, profession, courriel, téléphone", "សាលារៀន ក្រុមហ៊ុន មុខរបរ អ៊ីមែល ទូរស័ព្ទ"),
}

# The header and value encodings use separate reference sets. Short lists of
# names resemble other sample lists more closely than definitions of names.
SAMPLE_REFERENCES = {
    'name': ('សុវណ្ណ ស្រីពេជ្រ | Laurent Arnaud | មាស ពន្លឺ (Meas Ponleu)', 'Alexandra Marchand | នី សុជាតា | Huot Vantheary'),
    'khmer_name': ('សួន សុផាត | កែវ សុគន្ធា | សម រតនៈ', 'សុន សុភក្ដី | ហ៊ុយ ចាន់ណា | កៅ វិសាល'),
    'latin_name': ('Gabrielle Chevrier | Nicolas Baudry | Morgan Williams', 'Serey Voeun | Mélanie Villemin | Khun Sokunthea'),
    'first_name': ('Jonas | Cécile | Serey', 'ណារី | កញ្ញា | សុខា'),
    'last_name': ('Mercier | Brassard | Bui', 'ព្រាប | ឡាយ | សែម'),
    'alternative_name': ('Bébé | Titi | Margot', 'អាអូន | ពៅ | មីមី'),
    'external_ref': ('AB-00013 | ID00019 | PAT-371', '000092351 | 38118221 | 19203840'),
    'date_of_birth': ('1978-12-05 | 2001-03-21 | 1986-04-30', '12/07/1997 | 05/08/1985 | 08/02/2007'),
    'gender': ('Female | Male | Other', 'féminin | masculin | ស្រី | ប្រុស'),
    'address': ('5 impasse des Jardins | 180 chemin du Lac | 9 East Road', 'ភូមិស្វាយ ឃុំឈើទាល | ផ្លូវលេខ ៥៤ | ស្រុកបាភ្នំ'),
    'description': ('Veuillez joindre le formulaire signé. | Ce dossier a été révisé et validé par le secrétariat.', 'The application was approved during the meeting on Wednesday. | The supporting form has been sent to the office.'),
    'other': ('Université du Centre | Société ABC | Atelier du Coin', '+33-01-00-00-01 | contact@example.test | 21 | 65'),
}

DATE = re.compile(r"^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(?:[T ].*)?$")
ID = re.compile(r"^(?=\S*\d)[\w./+#-]+$")
ADDRESS = re.compile(r"\b(?:street|road|avenue|rue|boulevard|village|commune|province|district)\b|ភូមិ|ឃុំ|សង្កាត់|ស្រុក|ខេត្ត|ផ្លូវ", re.I)
GENDER = frozenset({"male", "female", "other", "unknown", "m", "f", "homme", "femme", "masculin", "féminin", "ប្រុស", "ស្រី"})


def script_of(value: str) -> str:
    scripts = set()
    for char in value:
        if not ud.category(char).startswith("L"):
            continue
        name = ud.name(char, "")
        if name.startswith("KHMER"):
            scripts.add("khmer")
        elif name.startswith("LATIN"):
            scripts.add("latin")
        else:
            scripts.add("unknown")
    if "khmer" in scripts and "latin" in scripts:
        return "mixed"
    return next(iter(scripts)) if len(scripts) == 1 else "unknown"


def value_kind(value: str) -> str:
    if DATE.fullmatch(value):
        return "date_of_birth"
    if value.lower() in GENDER:
        return "gender"
    if ADDRESS.search(value):
        return "address"
    if "@" in value or re.fullmatch(r"[+\d() .-]*\d[+\d() .-]*", value):
        return "external_ref" if value.isdecimal() else "other"
    if ID.fullmatch(value):
        return "external_ref"
    if len(value) > 80 or len(value.split()) > 7 or re.search(r"[:<>!?។៕]", value):
        return "description"
    if script_of(value) != "unknown" and all(
        ud.category(char)[0] in "LMZ" or char in "'’-.()/,|;\u200b\u200c\u200d"
        for char in value
    ):
        return "name_like"
    return "other"


class BgeEncoder:
    def __init__(self):
        import torch
        from transformers import AutoModel, AutoTokenizer

        path = os.getenv("COLUMN_MODEL_PATH", MODEL_ID)
        self.device = os.getenv("COLUMN_MODEL_DEVICE", "cpu")
        self.torch = torch
        if self.device == "cpu":
            torch.set_num_threads(max(1, int(os.getenv("COLUMN_MODEL_THREADS", "4"))))
        options = {"revision": MODEL_REVISION, "use_safetensors": False} if path == MODEL_ID else {}
        self.tokenizer = AutoTokenizer.from_pretrained(path, revision=options.get("revision"))
        self.model = AutoModel.from_pretrained(path, weights_only=True, **options).eval().to(self.device)

    def __call__(self, texts: list[str]) -> np.ndarray:
        vectors = []
        with self.torch.inference_mode():
            for start in range(0, len(texts), 16):
                tokens = self.tokenizer(texts[start:start + 16], padding=True, truncation=True,
                                        max_length=96, return_tensors="pt").to(self.device)
                pooled = self.model(**tokens).last_hidden_state[:, 0]
                vectors.append(self.torch.nn.functional.normalize(pooled, dim=1).cpu().numpy())
        return np.concatenate(vectors)


class ColumnDetector:
    def __init__(self, encoder, thresholds=None):
        self.encode = encoder
        self.thresholds = thresholds or {}
        self.fields = list(REFERENCES)
        header_texts = [text for field in self.fields for text in REFERENCES[field]]
        sample_texts = [text for field in self.fields for text in SAMPLE_REFERENCES[field]]
        references = self.encode(header_texts + sample_texts)
        self.header_vectors = references[:len(header_texts)]
        self.sample_vectors = references[len(header_texts):]
        self.inference_lock = Lock()

    def detect(self, columns: list[dict]) -> list[dict]:
        usable = [[value.strip() for value in col["samples"] if value.strip()] for col in columns]
        queries = []
        for col, samples in zip(columns, usable, strict=True):
            queries.extend((col["header"].strip(), " | ".join(samples[:4])))
        unique = list(dict.fromkeys(query for query in queries if query))
        embeddings = {}
        if unique:
            with self.inference_lock:
                embeddings = dict(zip(unique, self.encode(unique), strict=True))

        def similarities(query, references):
            if not query:
                return None
            return (embeddings[query] @ references.T).reshape(len(self.fields), -1).max(axis=1)

        return [
            self.rank(col, samples, similarities(queries[2 * i], self.header_vectors),
                      similarities(queries[2 * i + 1], self.sample_vectors))
            for i, (col, samples) in enumerate(zip(columns, usable, strict=True))
        ]

    def rank(self, col, samples, header_scores, sample_scores):
        scripts = Counter(script_of(value) for value in samples)
        kinds = Counter(value_kind(value) for value in samples)
        size = len(samples) or 1
        name_ratio = kinds["name_like"] / size
        mixed = bool(scripts["mixed"] or (scripts["khmer"] and scripts["latin"]))
        script = "mixed" if mixed else "khmer" if scripts["khmer"] else "latin" if scripts["latin"] else "unknown"
        scores = {}
        for index, field in enumerate(self.fields):
            header_cosine = float(header_scores[index]) if header_scores is not None else None
            sample_cosine = float(sample_scores[index]) if sample_scores is not None else None
            if header_cosine is not None and sample_cosine is not None:
                score = header_cosine * .74 + sample_cosine * .26
            else:
                score = next((v for v in (header_cosine, sample_cosine) if v is not None), 0.0)
            if samples:
                score += (.065 * name_ratio - .17 * (1 - name_ratio)) if field in NAME_FIELDS else .24 * kinds[field] / size
            scores[field] = {"field": field, "score": score, "headerCosine": header_cosine, "sampleCosine": sample_cosine}

        ranked = sorted(scores.values(), key=lambda candidate: candidate["score"], reverse=True)
        semantic = ranked[0]["field"]
        target = semantic
        has_header = bool(col["header"].strip())
        reason = [f"Closest combined match: {semantic.replace('_', ' ')}."]
        if samples:
            reason.append(f"Sample scripts: {', '.join(f'{key} ({count})' for key, count in sorted(scripts.items()))}.")
        combined_name = semantic in FULL_NAME_FIELDS or (not has_header and semantic in NAME_FIELDS)
        if combined_name:
            target = {"khmer": "khmer_name", "latin": "latin_name"}.get(script, "name") if samples else semantic
            if target != semantic:
                reason.append("The sampled script changes the full-name mapping.")
        if mixed:
            reason.append("Khmer and Latin occur together in this column. Import checks script per row.")
        margin = ranked[0]["score"] - ranked[1]["score"]
        if combined_name:
            family = FULL_NAME_FIELDS if has_header else NAME_FIELDS
            margin = ranked[0]["score"] - next(p["score"] for p in ranked if p["field"] not in family)
        sample_only_name = len(samples) >= 3 and sum(len(value.split()) >= 2 for value in samples) >= len(samples) * .75
        eligible = bool(
            len(samples) >= 2 and (target not in NAME_FIELDS or name_ratio >= .75)
            and (has_header or target not in NAME_FIELDS or sample_only_name)
            and (target not in NAME_FIELDS or script != "unknown")
            and (not mixed or combined_name or semantic not in NAME_FIELDS)
        )
        if target in NAME_FIELDS and not eligible:
            reason.append("The header or sampled values provide too little evidence for automatic mapping.")
        if not has_header and not samples:
            target = "unknown"
            reason = ["The column has no header or sampled values."]
        policy_key = target if has_header else f"{target}:sample"
        policy = self.thresholds.get(policy_key)
        accepted = bool(eligible and policy and ranked[0]["score"] >= policy["score"] and margin >= policy["margin"])
        confidence = "high" if accepted else "review" if samples or col["header"].strip() else "low"
        if not accepted:
            reason.append("Review the mapping before import.")
        return {
            "index": col["index"], "field": target, "confidence": confidence, "automatic": accepted,
            "script": script, "scriptCounts": dict(scripts), "predictions": ranked,
            "explanation": " ".join(reason),
            "score": ranked[0]["score"], "margin": margin, "eligible": eligible,
            "policyKey": policy_key,
            "nonNameEvidence": len(samples) >= 2 and sum(kinds[key] for key in (
                "external_ref", "address", "date_of_birth", "gender", "description",
            )) / size >= .75,
        }


_detector: ColumnDetector | None = None
_load_lock = Lock()


def get_column_detector() -> ColumnDetector:
    global _detector
    with _load_lock:
        if _detector is None:
            configured_path = os.getenv("COLUMN_CALIBRATION_PATH")
            path = Path(configured_path) if configured_path else Path(__file__).with_name("evaluation") / "column_calibration.json"
            thresholds = {}
            if configured_path or path.is_file():
                calibration = json.loads(path.read_text(encoding="utf-8"))
                if calibration.get("model") != MODEL_ID or calibration.get("revision") != MODEL_REVISION \
                        or calibration.get("scoringVersion") != SCORING_VERSION:
                    raise ValueError("Column calibration does not match the configured model and scoring version")
                thresholds = calibration["thresholds"]
            _detector = ColumnDetector(BgeEncoder(), thresholds)
        return _detector
