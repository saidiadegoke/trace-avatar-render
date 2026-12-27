/**
 * trace-avatar-render — turn a trace-avatar guide into a GIF or MP4 by playing it on the real app.
 *
 *   import { render } from 'trace-avatar-render';
 *   await render({ trace: './invoice.trace.json', url: 'http://localhost:3000/app', out: ['invoice.gif'] });
 */

export { render, finish, formatOf, cardOf, badgeAt } from './render';
export { brandOf, brandFile, canvasOf, watermarkOf, zoomFor, CANVASES, CORNERS } from './brand';
export type { Brand, CameraSpec, Canvas, CanvasSpec, Corner, Watermark } from './brand';
export type { FinishOptions, OutFormat, OutSpec, RenderOptions, RenderOutput, RenderResult } from './render';
export { capture, findPlayer, RenderError } from './capture';
export type { Capture, CaptureOptions, CapturedFrame } from './capture';
export { editList, spansOf, durationOf, sourceAt, outputAt, frameTimes, pickFrames, withHolds, withCards, cardFrames, DEFAULT_MAX_WAIT_MS } from './timeline';
export type { Phase, Segment, Span, TimelineEvent, EditOptions } from './timeline';
export { encodeGif, createGifWriter, paletteOf } from './gif';
export type { GifOptions, GifResult, GifWriter } from './gif';
export { encodeMp4, findFfmpeg, mp4Args } from './mp4';
export { resize, crop, fitWidth, pixel } from './image';
export type { Image } from './image';
export { cameraKeys, cameraPath, ZOOM_KINDS } from './camera';
export type { Action, CameraOptions, Rect } from './camera';
export { layoutOf } from './layout';
export type { FrameStyle, Layout } from './layout';
export { drawRegion, overlay, crossfade, blank } from './compose';
export { createLayers, dataUri, DEFAULT_BACKGROUND } from './layers';
export type { CardOptions, Layers } from './layers';
export { actionsOf, stepCues, pageAt, cueAt } from './plan';
export { toVtt, captionCues, chapterCues } from './vtt';
export type { Cue } from './vtt';
export { toWav, fromWav, fromS16le, resample, trimSilence, mix, msOf, TRACK_RATE } from './audio';
export type { Pcm } from './audio';
export { voiceOf, geminiVoice, openAiVoice, sayVoice, cached, GEMINI_TTS } from './voice';
export type { Voice } from './voice';
export { linesOf, parseScript, planNarration, narrationText, suggestScript } from './narration';
export type { NarrationPlan, PlannedLine, PlanOptions, Script } from './narration';
export { providerOf, runQa } from './ai';
export { repairGuide, stallInspector, repairScriptOf } from './repair';
export type { RepairOutcome, RepairSuggestion, Unresolved } from './repair';
export { checkCatalogue, catalogueId, vttEnds, mp4Head, CATALOGUE_SPEC, CATALOGUE_KINDS, CATALOGUE_SHAPES, CATALOGUE_FORMATS, CATALOGUE_REQUIRED } from './catalogue';
export type { Catalogue, CatalogueEntry, CatalogueCheck, CheckOptions } from './catalogue';
export { direct, lookOptions, cardCaption, cardsOf, sayFrom, aliasOf, rerouted, arrowSprite, drawCursor, cursorAt, withCursor, frameScale, pathOf, travelMs, DIRECTOR_VIEWPORT, SKIP_KEEP_MS } from './director';
export type { Alias, Director, DirectOptions, DirectResult, DirectorCard, LookOf, Scene, Session, Shot, Move, Point, Sprite } from './director';
export { loadCampaign, checkCampaign, readCampaign, rendersOf, filesOf, shapeTag, endsWithOf, progressOf, statusOf, makeCampaign, ensureApp, saysOf, CAMPAIGN_KINDS, CAMPAIGN_SHAPES } from './campaign';
export type { Campaign, CampaignApp, CampaignLook, CampaignVideo, CampaignRender, LoadedCampaign, Made, MakeOptions, Progress } from './campaign';
export { blurScript, blurTexts, namesFrom, patternsIn, BLUR_PATTERNS } from './blur';
export type { BlurSpec } from './blur';
export { checkVideo, checkTimes, cuesOf, frameLabel, inTitle, isBlank } from './check';
export type { CheckResult, SaidCue } from './check';
export { refuseScript, isPayment, PAYMENT_PATH } from './refuse';
export type { RefuseSpec } from './refuse';
export { appColor, momentsOf, readable, regionOf, thumbLayout } from './thumbs';
export type { Moment, Thumb, ThumbKind, ThumbOptions } from './thumbs';
export { checkLines, loudnessCheck, measureMp4, movingCheck, parseMeasure, scenesCheck, scorecardOf, smoothCheck, syncCheck, textCheck } from './score';
export type { Measure, ScoreCheck, ScoreId, Scorecard } from './score';
