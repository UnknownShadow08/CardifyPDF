import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  CHAPTERS_BY_SUBJECT,
  findChapter,
  searchChapters,
} from '../core/flashcards/chapters';
import { parseFlashcardAiJson } from '../core/flashcards/FlashcardAiService';
import {
  buildVaultZipBlob,
  sanitizeZipFileName,
  saveImageBlob,
} from '../core/flashcards/FlashVaultStorage';
import {
  buildImagePath,
  generateFid,
  isFlashcardComplete,
  type FlashcardRecord,
} from '../core/flashcards/types';

describe('Flashcards domain & Flash-Vault', () => {
  it('loads exact chapter catalogs for Physics, Chemistry, and Maths', () => {
    expect(CHAPTERS_BY_SUBJECT.Physics).toHaveLength(32);
    expect(CHAPTERS_BY_SUBJECT.Chemistry).toHaveLength(35);
    expect(CHAPTERS_BY_SUBJECT.Maths).toHaveLength(32);

    const electro = searchChapters('Chemistry', 'electro');
    expect(electro.map((c) => c.name)).toEqual(['Electrochemistry']);

    const optics = searchChapters('Physics', 'Optics');
    expect(optics.map((c) => c.name)).toEqual(['Ray Optics', 'Wave Optics']);

    expect(findChapter('Maths', 'Definite Integration')?.number).toBe(28);
  });

  it('generates unique FIDs, image paths, and enforces 4-input completeness', () => {
    const fid1 = generateFid(1);
    const fid2 = generateFid(2);
    expect(fid1).toMatch(/^FID-0001-[A-Z0-9]{4}$/);
    expect(fid1).not.toBe(fid2);
    expect(buildImagePath(fid1, 'front')).toBe(`images/${fid1}-front.png`);
    expect(buildImagePath(fid1, 'back')).toBe(`images/${fid1}-back.png`);

    const baseCard: FlashcardRecord = {
      fid: fid1,
      front: { text: 'What is Ohm law?', imagePath: null },
      back: { text: '', imagePath: null },
      subject: 'Physics',
      chapter: 'Current Electricity',
      chapterSection: 'Electromagnetism',
      chapterNumber: 21,
      sourcePdf: { title: 'Physics.pdf', pageNumber: 79 },
      aiStatus: 'partial_no_answer',
      isGenerating: false,
      status: 'draft',
      createdAt: '2026-12-18T12:00:00Z',
      updatedAt: '2026-12-18T12:00:00Z',
    };

    // Missing back side -> locked
    expect(isFlashcardComplete(baseCard)).toBe(false);

    // Back side image alone satisfies back side requirement
    expect(
      isFlashcardComplete({
        ...baseCard,
        back: { text: '', imagePath: buildImagePath(fid1, 'back') },
      })
    ).toBe(true);

    // Invalid chapter for subject -> locked
    expect(
      isFlashcardComplete({
        ...baseCard,
        back: { text: 'V = IR', imagePath: null },
        chapter: 'Electrochemistry',
      })
    ).toBe(false);

    // All 4 valid -> unlocked
    expect(
      isFlashcardComplete({
        ...baseCard,
        back: { text: '$V = IR$', imagePath: null },
      })
    ).toBe(true);
  });

  it('parses AI JSON responses cleanly including fenced markdown JSON', () => {
    const fenced = '```json\n{"question":"What is $E$?","answer":"$mc^2$"}\n```';
    expect(parseFlashcardAiJson(fenced)).toEqual({
      question: 'What is $E$?',
      answer: '$mc^2$',
    });

    const missingAnswer = '{"question":"Derive lens maker formula","answer":""}';
    expect(parseFlashcardAiJson(missingAnswer)).toEqual({
      question: 'Derive lens maker formula',
      answer: '',
    });

    expect(parseFlashcardAiJson('not json')).toBeNull();
  });

  it('exports ZIP with data.json and linked images/ files', async () => {
    const fid = 'FID-0042-TEST';
    const frontPath = buildImagePath(fid, 'front');
    const backPath = buildImagePath(fid, 'back');

    await saveImageBlob(frontPath, new Blob(['front-png-bytes'], { type: 'image/png' }));
    await saveImageBlob(backPath, new Blob(['back-png-bytes'], { type: 'image/png' }));

    const card: FlashcardRecord = {
      fid,
      front: { text: 'Equivalent weight formula?', imagePath: frontPath },
      back: { text: '$\\frac{\\text{atomic mass}}{\\text{valency}}$', imagePath: backPath },
      subject: 'Chemistry',
      chapter: 'Some Basic Concepts of Chemistry',
      chapterSection: 'Physical Chemistry',
      chapterNumber: 1,
      sourcePdf: { title: 'Chem.pdf', pageNumber: 4 },
      aiStatus: 'ok',
      isGenerating: false,
      status: 'saved',
      createdAt: '2026-12-18T12:00:00Z',
      updatedAt: '2026-12-18T12:00:00Z',
    };

    const zipBlob = await buildVaultZipBlob([card]);
    const loadedZip = await JSZip.loadAsync(await zipBlob.arrayBuffer());

    const dataFile = loadedZip.file('data.json');
    expect(dataFile).not.toBeNull();
    const manifest = JSON.parse(await dataFile!.async('string')) as {
      totalFlashcards: number;
      flashcards: Array<{
        fid: string;
        front: { text: string; imagePath: string | null };
        back: { text: string; imagePath: string | null };
      }>;
    };

    expect(manifest.totalFlashcards).toBe(1);
    expect(manifest.flashcards[0]!.fid).toBe(fid);
    expect(manifest.flashcards[0]!.front.imagePath).toBe(frontPath);
    expect(manifest.flashcards[0]!.back.imagePath).toBe(backPath);

    expect(await loadedZip.file(frontPath)!.async('string')).toBe('front-png-bytes');
    expect(await loadedZip.file(backPath)!.async('string')).toBe('back-png-bytes');
    expect(sanitizeZipFileName('my-chemistry-deck')).toBe('my-chemistry-deck.zip');
  });
});
