import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NlpService } from '../nlp/nlp.service.js';
import { NamesController } from './names.controller.js';

const RESULT = {
  score: 93,
  explanation: 'Fictional comparison.',
  distance: 1,
  maxLength: 7,
  method: 'hybrid-xgboost' as const,
  matchedVariant: 'Sokh',
  variantType: 'spelling-candidate',
  dictionaryEntry: null,
};

function failureDetails(error: unknown): unknown {
  return (error as BadRequestException).getResponse();
}

describe('NamesController', () => {
  let controller: NamesController;
  const compare = vi.fn();
  const checkDuplicates = vi.fn();

  beforeEach(async () => {
    compare.mockReset();
    checkDuplicates.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NamesController],
      providers: [{ provide: NlpService, useValue: { compare, checkDuplicates } }],
    }).compile();

    controller = module.get(NamesController);
  });

  it('returns the approved success envelope with mapped evidence', async () => {
    compare.mockResolvedValue(RESULT);

    await expect(
      controller.compare({ firstName: 'សុខ ដារ៉ា', secondName: 'Sokh Dara' }),
    ).resolves.toEqual({
      success: true,
      data: {
        score: 93,
        confidenceLevel: 'high',
        comparisonType: 'khmer_latin',
        method: 'hybrid-xgboost',
        explanation: 'Fictional comparison.',
        details: {
          normalizedFirstName: null,
          normalizedSecondName: null,
          matchedVariant: 'Sokh',
          variantType: 'spelling-candidate',
          distance: 1,
          maxLength: 7,
        },
        thresholdVersion: 'v1-50-80',
      },
    });
    expect(compare).toHaveBeenCalledWith('សុខ ដារ៉ា', 'Sokh Dara');
  });

  it('trims and collapses whitespace before forwarding', async () => {
    compare.mockResolvedValue(RESULT);

    await controller.compare({ firstName: '  Sok   Dara  ', secondName: 'សុខ ដារ៉ា' });

    expect(compare).toHaveBeenCalledWith('Sok Dara', 'សុខ ដារ៉ា');
  });

  it('rejects missing, empty or non-string names with field details', async () => {
    await expect(controller.compare({ firstName: 'A' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      controller.compare({ firstName: '   ', secondName: 'B' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      controller.compare({ firstName: 1, secondName: 'B' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(compare).not.toHaveBeenCalled();

    try {
      await controller.compare({ firstName: '', secondName: 12345 });
    } catch (error) {
      expect(failureDetails(error)).toEqual({
        message: 'Invalid comparison input.',
        details: [
          { field: 'firstName', message: 'Name must not be empty.' },
          { field: 'secondName', message: 'Name must be a string.' },
        ],
      });
    }
  });

  it('rejects unknown fields and non-object bodies', async () => {
    await expect(
      controller.compare({ firstName: 'A', secondName: 'B', extra: true }),
    ).rejects.toThrow(/Invalid comparison input/);
    await expect(controller.compare(null)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects names longer than 150 code points as validation errors', async () => {
    const error = await controller
      .compare({ firstName: 'a'.repeat(151), secondName: 'B' })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(BadRequestException);
    expect(failureDetails(error)).toMatchObject({
      details: [{ field: 'firstName', message: 'Name must be at most 150 characters.' }],
    });
  });

  it('rejects numeric-only, markup, control characters and unsupported scripts', async () => {
    for (const firstName of ['123456', '<b>Sok</b>', 'Sok\nDara', 'Иван']) {
      await expect(
        controller.compare({ firstName, secondName: 'Sok Dara' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    }

    expect(compare).not.toHaveBeenCalled();
  });

  it('accepts mixed Khmer/Latin names and punctuation', async () => {
    compare.mockResolvedValue(RESULT);

    await controller.compare({ firstName: 'សុខ Dara', secondName: "O'Connor" });

    expect(compare).toHaveBeenCalledWith('សុខ Dara', "O'Connor");
  });

  it('forwards validated duplicate candidates and returns the component evidence', async () => {
    const result = {
      name: 'សុខ ដារ៉ា',
      results: [
        {
          candidate: 'Sokh Dara',
          spelling: 89,
          variant: 100,
          phonetic: 100,
          score: 96,
          matchedBy: 'variant',
          decision: 'likely_match',
        },
      ],
      bestMatch: 'Sokh Dara',
    };
    checkDuplicates.mockResolvedValue(result);

    await expect(
      controller.checkDuplicates({
        name: ' សុខ   ដារ៉ា ',
        candidates: [' Sokh  Dara '],
      }),
    ).resolves.toEqual({ success: true, data: result });
    expect(checkDuplicates).toHaveBeenCalledWith('សុខ ដារ៉ា', ['Sokh Dara']);
  });

  it('rejects invalid duplicate candidate lists without calling NLP', async () => {
    await expect(
      controller.checkDuplicates({ name: 'សុខ', candidates: [] }),
    ).rejects.toThrow(/Invalid duplicate-check input/);
    await expect(
      controller.checkDuplicates({
        name: 'សុខ',
        candidates: ['Sok', ...Array.from({ length: 50 }, (_, index) => `Name ${index}`)],
      }),
    ).rejects.toThrow(/Invalid duplicate-check input/);
    await expect(
      controller.checkDuplicates({ name: 'សុខ', candidates: ['<b>Sok</b>'] }),
    ).rejects.toThrow(/Invalid duplicate-check input/);
    expect(checkDuplicates).not.toHaveBeenCalled();
  });
});
