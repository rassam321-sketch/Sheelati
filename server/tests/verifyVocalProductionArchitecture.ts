import assert from 'node:assert/strict';
import {
  AudioGenerationError,
  classifyGenerationMode,
} from '../providers/adapters/types';
import {
  getAllProviderAdapters,
  getProviderAdapter,
  PROVIDER_COMPARISON_MATRIX,
  resolveConfiguredTrueSingingAdapter,
} from '../providers/adapters/providerRegistry';
import {
  audioEditingService,
  audioExportService,
  costEstimationService,
  generationJobService,
  songStructureService,
  THREE_STUDIO_CATALOG,
  vocalMusicGenerationService,
  voiceProfileService,
} from '../services/production';

async function runVerificationSuite() {
  const results: Array<{ name: string; passed: boolean; detail: string }> = [];

  async function test(name: string, fn: () => void | Promise<void>) {
    try {
      await fn();
      results.push({ name, passed: true, detail: 'OK' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name, passed: false, detail: msg });
    }
  }

  // Ensure zero paid flags are enabled during tests
  delete process.env.LYRIA_4_PAID_ENABLED;
  delete process.env.LYRIA_PAID_ENABLED;
  delete process.env.ELEVENLABS_PAID_ENABLED;

  await test('1. Strict distinction: true_melodic_singing vs spoken_poetry_tts vs instrumental_only', () => {
    assert.equal(classifyGenerationMode('melodic_singing', true, true), 'true_melodic_singing');
    assert.equal(classifyGenerationMode('spoken_poetry_with_music', false, true), 'spoken_poetry_tts');
    assert.equal(classifyGenerationMode('rhythmic_spoken_poetry', false, true), 'spoken_poetry_tts');
    assert.equal(classifyGenerationMode('instrumental_preview', false, false), 'instrumental_only');

    // Even if a buggy/spoofed hybrid adapter attempted to report isTrueSinging=true,
    // VocalMusicGenerationService MUST downgrade it because hybrid adapter does NOT support true singing!
    const hybridAdapter = getProviderAdapter('sheelati_hybrid_vocal_dsp')!;
    const enforced = vocalMusicGenerationService.enforceStrictClassification(hybridAdapter, {
      isTrueSinging: true,
      hasArtistVocal: true,
      generationMode: 'melodic_singing',
    });
    assert.equal(enforced.isTrueSinging, false);
    assert.equal(enforced.canonicalClassification, 'spoken_poetry_tts');

    // By contrast, Lyria 4 supports true melodic singing
    const lyria4 = getProviderAdapter('google_lyria_4')!;
    const enforcedLyria4 = vocalMusicGenerationService.enforceStrictClassification(lyria4, {
      isTrueSinging: true,
      hasArtistVocal: true,
      generationMode: 'melodic_singing',
    });
    assert.equal(enforcedLyria4.isTrueSinging, true);
    assert.equal(enforcedLyria4.canonicalClassification, 'true_melodic_singing');
  });

  await test('2. Strict Paid-Approval Gate: zero paid API calls & zero silent TTS substitution', async () => {
    assert.equal(resolveConfiguredTrueSingingAdapter(), null);

    for (const id of ['google_lyria_4', 'google_lyria_3', 'elevenlabs_music']) {
      const adapter = getProviderAdapter(id)!;
      assert.equal(adapter.isConfigured(), false, `${id} must stay unconfigured without paid approval`);
    }

    const res = await vocalMusicGenerationService.startVocalProductionJob({
      ownerId: 'test_user_1',
      projectId: 'proj_test_1',
      studioType: 'shayla',
      subGenre: 'shayla_praise_pride',
      title: 'اختبار شيلة فخر',
      lyrics: '[المقدمة]\nيا دارنا اللي للمكارم منارة\n[اللازمة]\nفي ظل عزك نرتقي للمعالي',
      dialect: 'najdi',
      voiceProfileId: 'male_deep_powerful',
      regionalStyle: 'najdi',
      maqam: 'bayati',
      mood: 'luxurious',
      bpm: 98,
      durationSec: 120,
      preferredProviderId: 'google_lyria_4',
    });

    assert.equal(res.paidCallExecuted, false);
    assert.equal(res.job.status, 'awaiting_paid_activation');
    assert.equal(res.job.actualCostUsd, 0);
    assert.equal(res.job.isTrueSinging, false);
    assert.equal(res.job.providerId, 'google_lyria_4');
    assert.equal(res.job.concepts.length, 3);

    // Explicitly passing the TTS hybrid provider for true singing MUST be rejected!
    await assert.rejects(
      () =>
        vocalMusicGenerationService.startVocalProductionJob({
          ownerId: 'test_user_1',
          projectId: 'proj_test_tts_reject',
          studioType: 'song',
          subGenre: 'song_tarab',
          title: 'محاولة خلط TTS بالغناء',
          lyrics: 'على وتر الشوق غنيت اسمك',
          dialect: 'khaleeji',
          voiceProfileId: 'male_deep_powerful',
          regionalStyle: 'khaleeji',
          maqam: 'hijaz',
          mood: 'shaji',
          bpm: 90,
          durationSec: 120,
          preferredProviderId: 'sheelati_hybrid_vocal_dsp',
        }),
      (err: unknown) => err instanceof AudioGenerationError && err.code === 'UNSUPPORTED_OPERATION'
    );
  });

  await test('3. All 3 Independent Studios & complete sub-genre coverage (9 + 8 + 8)', () => {
    assert.equal(THREE_STUDIO_CATALOG.shayla.subGenres.length, 9);
    assert.equal(THREE_STUDIO_CATALOG.song.subGenres.length, 8);
    assert.equal(THREE_STUDIO_CATALOG.zaffa.subGenres.length, 8);
    assert.equal(THREE_STUDIO_CATALOG.zaffa.supportsZaffaNames, true);
  });

  await test('4. Original Licensed Voice Library: Male/Female eligibility & zero artist impersonation', () => {
    const cleanCheck = voiceProfileService.verifyNoArtistImpersonation();
    assert.equal(cleanCheck.passed, true);
    assert.ok(cleanCheck.count >= 12);

    const shaylaVoices = voiceProfileService.getVoicesForStudio({
      studioType: 'shayla',
      subGenre: 'shayla_energetic',
    });
    assert.equal(shaylaVoices.femaleVoicesEligible, false);
    assert.equal(shaylaVoices.voices.some((v) => v.gender === 'female'), false);

    const femaleZaffaVoices = voiceProfileService.getVoicesForStudio({
      studioType: 'zaffa',
      subGenre: 'zaffa_female',
    });
    assert.equal(femaleZaffaVoices.femaleVoicesEligible, true);
    assert.equal(femaleZaffaVoices.voices.some((v) => v.gender === 'female'), true);

    // Singing-only voice must be rejected by hybrid TTS provider (never silently swapped!)
    const ttsCheck = voiceProfileService.resolveForGeneration(
      'female_zaffa_royal',
      'sheelati_hybrid_vocal_dsp'
    );
    assert.equal(ttsCheck.ok, false);

    // Same voice IS supported on Google Lyria 4
    const lyriaCheck = voiceProfileService.resolveForGeneration('female_zaffa_royal', 'google_lyria_4');
    assert.equal(lyriaCheck.ok, true);
  });

  await test('5. User Lyrics Verbatim Preservation & Sectioning (zero silent overwrite)', () => {
    const rawPoem =
      '[المقدمة]\nأقبلي يا بدر الليالي وزين الحضور\n[اللازمة]\nخطوتك عطر ينثر الفرح والسرور\n[الخاتمة]\nدامت أفراحكم على مر العصور';
    const check = songStructureService.verifyUserLyricsPreserved(rawPoem, rawPoem);
    assert.equal(check.preserved, true);
    assert.equal(check.originalWordCount, check.candidateWordCount);

    const tamperedCheck = songStructureService.verifyUserLyricsPreserved(
      rawPoem,
      'نص مختلف تماماً تم تغييره بدون إذن'
    );
    assert.equal(tamperedCheck.preserved, false);
  });

  await test('6. 3 Genuinely Distinct Vocal Concepts (A/B/C differ in melody, performance & arrangement)', () => {
    const concepts = vocalMusicGenerationService.buildThreeDistinctConcepts({
      studioType: 'zaffa',
      subGenre: 'zaffa_bride_entrance',
      dialect: 'khaleeji',
      regionalStyle: 'modern_gulf',
      maqam: 'nahawand',
      mood: 'luxurious',
      bpm: 82,
      voiceDescriptorEn: 'Regal Gulf female soprano vocalist',
    });
    assert.equal(concepts.length, 3);
    const [a, b, c] = concepts;
    assert.notEqual(a.melodyDirectionAr, b.melodyDirectionAr);
    assert.notEqual(b.melodyDirectionAr, c.melodyDirectionAr);
    assert.notEqual(a.performanceDirectionAr, c.performanceDirectionAr);
    assert.notEqual(a.arrangementDirectionAr, b.arrangementDirectionAr);
    assert.notEqual(a.direction.providerPromptEn, b.direction.providerPromptEn);
    assert.notEqual(b.direction.providerPromptEn, c.direction.providerPromptEn);
  });

  await test('7. Unified Provider Architecture & Verified 2026 Comparison Matrix', () => {
    const adapters = getAllProviderAdapters();
    assert.ok(adapters.some((a) => a.id === 'google_lyria_4'));
    assert.ok(adapters.some((a) => a.id === 'google_lyria_3'));
    assert.ok(adapters.some((a) => a.id === 'elevenlabs_music'));

    const lyria4Row = PROVIDER_COMPARISON_MATRIX.find((r) => r.providerId === 'google_lyria_4');
    assert.equal(lyria4Row?.statusTag, 'recommended_primary');

    const sunoRow = PROVIDER_COMPARISON_MATRIX.find((r) => r.providerId === 'suno');
    assert.equal(sunoRow?.statusTag, 'unavailable_for_saas');
  });

  await test('8. CostEstimationService, AudioEditingService & AudioExportService (zero paid calls)', async () => {
    const est = costEstimationService.estimateGeneration({
      providerId: 'google_lyria_4',
      conceptCount: 3,
      durationSec: 180,
    });
    assert.equal(est.totalEstimatedUsd, 0.3);
    assert.equal(est.totalEstimatedSar, 1.13);
    assert.equal(est.isConfiguredOnServer, false);

    const jobs = generationJobService.listJobsForOwner('test_user_1');
    assert.ok(jobs.length >= 1);
    const latest = jobs[0];

    const editRes = await audioEditingService.applyStudioEdit({
      ownerId: 'test_user_1',
      jobId: latest.jobId,
      variant: 'A',
      operation: 'inpaint_section',
      startSec: 20,
      endSec: 45,
      instructionAr: 'إعادة توليد اللازمة بإحساس أقوى',
    });
    assert.equal(editRes.status, 'awaiting_paid_activation');

    const exportManifest = audioExportService.getExportManifest({
      ownerId: 'test_user_1',
      jobId: latest.jobId,
      variant: 'A',
    });
    assert.equal(exportManifest.ok, true);
    assert.equal(exportManifest.items.length, 4);
  });

  const failed = results.filter((r) => !r.passed);
  for (const r of results) {
    console.log(`${r.passed ? 'PASS' : 'FAIL'} | ${r.name}${r.passed ? '' : ` -> ${r.detail}`}`);
  }
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} tests passed.`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

runVerificationSuite().catch((err) => {
  console.error(err);
  process.exit(1);
});
