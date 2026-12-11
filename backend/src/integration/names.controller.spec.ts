import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { NlpService } from '../nlp/nlp.service.js';
import { NamesController } from './names.controller.js';

const RESULT = {
  score: 93,
  explanation: 'Fictional comparison.',
  distance: 1,
  maxLength: 7,
  method: 'dictionary-assisted' as const,
  matchedVariant: 'Sokh',
  variantType: 'spelling-candidate',
  dictionaryEntry: null,
};

describe('NamesController', () => {
  let controller: NamesController;
  const compare = vi.fn();

  beforeEach(async () => {
    compare.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [NamesController],
      providers: [{ provide: NlpService, useValue: { compare } }],
    }).compile();

    controller = module.get(NamesController);
  });

  it('forwards a valid request to the internal NLP service', async () => {
    compare.mockResolvedValue(RESULT);

    await expect(
      controller.compare({ firstName: 'សុខ ដារ៉ា', secondName: 'Sokh Dara' }),
    ).resolves.toEqual(RESULT);
    expect(compare).toHaveBeenCalledWith('សុខ ដារ៉ា', 'Sokh Dara');
  });

  it('rejects a missing, empty or non-string name', async () => {
    await expect(controller.compare({ firstName: 'A' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(controller.compare({ firstName: '   ', secondName: 'B' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(controller.compare({ firstName: 1, secondName: 'B' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(compare).not.toHaveBeenCalled();
  });

  it('rejects unknown fields and non-object bodies', async () => {
    await expect(
      controller.compare({ firstName: 'A', secondName: 'B', extra: true }),
    ).rejects.toThrow(/Unexpected field: extra/);
    await expect(controller.compare(null)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects names longer than 150 characters', async () => {
    await expect(
      controller.compare({ firstName: 'a'.repeat(151), secondName: 'B' }),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
  });
});
