"""CRNNResNet18 OCR model and CTC LabelConverter."""

from __future__ import annotations

import torch
import torch.nn as nn
from torchvision.models import resnet18

BLANK_IDX = 0


class LabelConverter:
    """Maps Unicode characters <-> CTC integer indices with greedy decoding."""

    def __init__(self, alphabet: str) -> None:
        # Index 0 is reserved for CTC blank token.
        unique_chars = list(dict.fromkeys(alphabet))
        self.alphabet = "".join(unique_chars)
        self.char_to_idx = {ch: i + 1 for i, ch in enumerate(unique_chars)}
        self.idx_to_char = {i + 1: ch for i, ch in enumerate(unique_chars)}
        self.num_classes = len(unique_chars) + 1

    def encode(self, text: str) -> list[int]:
        return [self.char_to_idx[ch] for ch in text if ch in self.char_to_idx]

    def decode_with_confidence(
        self, log_probs: torch.Tensor
    ) -> list[tuple[str, float]]:
        """Greedy CTC decode over log_probs of shape (T, B, C)."""
        probs = log_probs.exp()
        max_probs, preds = probs.max(dim=2)  # (T, B)
        preds = preds.transpose(0, 1).cpu()  # (B, T)
        max_probs = max_probs.transpose(0, 1).cpu()

        results: list[tuple[str, float]] = []
        for seq, conf_seq in zip(preds, max_probs):
            chars: list[str] = []
            confs: list[float] = []
            prev = BLANK_IDX
            for idx_t, prob_t in zip(seq.tolist(), conf_seq.tolist()):
                if idx_t != BLANK_IDX and idx_t != prev:
                    ch = self.idx_to_char.get(idx_t, "")
                    if ch:
                        chars.append(ch)
                        confs.append(float(prob_t))
                prev = idx_t
            text = "".join(chars).strip()
            confidence = sum(confs) / len(confs) if confs else 0.0
            results.append((text, round(confidence, 4)))
        return results


class CRNNResNet18(nn.Module):
    """ResNet18 feature extractor + BiLSTM sequence encoder + CTC head."""

    def __init__(self, num_classes: int, hidden_size: int = 256) -> None:
        super().__init__()
        backbone = resnet18(weights=None)
        # Adapt first conv to accept 1-channel grayscale input.
        backbone.conv1 = nn.Conv2d(1, 64, kernel_size=7, stride=(2, 2), padding=3, bias=False)
        # Keep more horizontal resolution in layer3/layer4 for dense Khmer glyphs.
        backbone.layer3[0].conv1.stride = (2, 1)
        backbone.layer3[0].downsample[0].stride = (2, 1)
        backbone.layer4[0].conv1.stride = (2, 1)
        backbone.layer4[0].downsample[0].stride = (2, 1)

        self.cnn = nn.Sequential(
            backbone.conv1,
            backbone.bn1,
            backbone.relu,
            backbone.maxpool,
            backbone.layer1,
            backbone.layer2,
            backbone.layer3,
            backbone.layer4,
        )
        self.height_pool = nn.AdaptiveAvgPool2d((1, None))
        self.rnn = nn.LSTM(
            input_size=512,
            hidden_size=hidden_size,
            num_layers=2,
            bidirectional=True,
            batch_first=False,
            dropout=0.1,
        )
        self.classifier = nn.Linear(hidden_size * 2, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Return CTC log probabilities of shape (T, B, num_classes)."""
        feat = self.cnn(x)  # (B, 512, H', W')
        feat = self.height_pool(feat).squeeze(2)  # (B, 512, W')
        seq = feat.permute(2, 0, 1)  # (T=W', B, 512)
        rnn_out, _ = self.rnn(seq)  # (T, B, 2*hidden)
        logits = self.classifier(rnn_out)  # (T, B, num_classes)
        return logits.log_softmax(dim=2)
