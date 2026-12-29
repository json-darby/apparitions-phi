// Every screen in the app. Screens load on demand so the drills' game engine is
// only fetched when a drill opens (it is still cached for offline use).

import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

type Screen = LazyExoticComponent<ComponentType<{ params: Record<string, string> }>>;

const L = (f: () => Promise<{ default: ComponentType<any> }>) => lazy(f) as Screen;

export const ROUTES: { path: string; screen: Screen; block?: string; chrome?: 'none'; extra?: true }[] = [
  // home is the path; the first version's day plan is kept at /today
  { path: '/', screen: L(() => import('../phi2/Path')) },
  { path: '/today', screen: L(() => import('../screens/Today')) },
  { path: '/explore', screen: L(() => import('../screens/Explore')) },
  { path: '/welcome', screen: L(() => import('../screens/Welcome')), chrome: 'none' },
  { path: '/primer', screen: L(() => import('../primer/Primer')), chrome: 'none' },
  { path: '/lesson', screen: L(() => import('../screens/Lesson')) },
  { path: '/foundations', screen: L(() => import('../screens/Foundations')) },
  { path: '/progress', screen: L(() => import('../screens/Progress')) },
  { path: '/readiness', screen: L(() => import('../screens/Readiness')) },
  { path: '/library', screen: L(() => import('../screens/Library')) },
  { path: '/numbers', screen: L(() => import('../screens/Numbers')) },
  { path: '/settings', screen: L(() => import('../screens/Settings')) },
  // Phi 2: the footprint path and its topics
  { path: '/path', screen: L(() => import('../phi2/Path')) },
  { path: '/stall', screen: L(() => import('../phi2/stall/Stall')) },
  { path: '/ears', screen: L(() => import('../phi2/ears/Ears')) },
  { path: '/clock', screen: L(() => import('../phi2/clock/Clock')) },
  { path: '/trip', screen: L(() => import('../phi2/trip/Trip')) },
  { path: '/letters', screen: L(() => import('../phi2/letters/Letters')) },
  { path: '/practice', screen: L(() => import('../phi2/use/Practice')) },
  { path: '/topic/:id', screen: L(() => import('../phi2/Topic')) },

  // Learn
  { path: '/review', screen: L(() => import('../screens/learn/Review')), block: 'review' },
  { path: '/new', screen: L(() => import('../screens/learn/NewItems')), block: 'new' },
  { path: '/listen', screen: L(() => import('../screens/learn/ListenRepeat')), block: 'new' },
  { path: '/tone-pairs', screen: L(() => import('../screens/learn/TonePairs')), block: 'tonelab' },
  { path: '/sentence', screen: L(() => import('../screens/learn/SentenceBuilder')), block: 'new' },
  { path: '/writing', screen: L(() => import('../screens/learn/WritingStudio')), block: 'writing' },
  { path: '/writing/paper', screen: L(() => import('../screens/learn/PaperPractice')), block: 'writing' },
  { path: '/writing/author', screen: L(() => import('../screens/learn/StrokeAuthor')) },
  { path: '/culture', screen: L(() => import('../screens/learn/CultureNote')), block: 'culture' },
  { path: '/checkpoint', screen: L(() => import('../screens/learn/Checkpoint')), block: 'review' },

  // Drills
  { path: '/drill/night-market', screen: L(() => import('../games/NightMarket')), block: 'drill', chrome: 'none' },
  { path: '/drill/heat-check', screen: L(() => import('../games/HeatCheck')), block: 'drill', chrome: 'none' },
  { path: '/drill/last-orders', screen: L(() => import('../games/LastOrders')), block: 'drill', chrome: 'none' },
  { path: '/drill/ink-run', screen: L(() => import('../games/InkRun')), block: 'drill', chrome: 'none' },
  { path: '/drill/tone-climb', screen: L(() => import('../games/ToneClimb')), block: 'drill', chrome: 'none' },

  // The Street
  { path: '/street', screen: L(() => import('../street/Street')), block: 'street', chrome: 'none' },
  { path: '/soi', screen: L(() => import('../street/things/Soi')), chrome: 'none' },
  { path: '/street/talk/:task', screen: L(() => import('../street/Talk')), block: 'street' },
  { path: '/street/meters-running', screen: L(() => import('../street/MetersRunning')), block: 'street', chrome: 'none' },
  { path: '/street/after-hours', screen: L(() => import('../street/AfterHours')), block: 'street' },
  { path: '/street/door-to-door', screen: L(() => import('../street/DoorToDoor')), block: 'street' },
  { path: '/cast', screen: L(() => import('../street/Cast')) },

  // School of the Night
  { path: '/school', screen: L(() => import('../school/SchoolMap')), block: 'school' },
  { path: '/school/section/:id', screen: L(() => import('../school/SchoolSection')), block: 'school' },
  { path: '/school/lesson', screen: L(() => import('../school/SchoolLesson')), block: 'school' },
  { path: '/school/custom', screen: L(() => import('../school/SchoolCustom')), block: 'school' },

  // Extras: beside the course, not part of it (extras/registry.ts lists them)
  { path: '/extras', screen: L(() => import('../extras/Extras')), extra: true },
  // The Tapes (a course companion; the material is the learner's own, locked)
  { path: '/tapes', screen: L(() => import('../tapes/Tapes')), extra: true },
  { path: '/tapes/unit/:n', screen: L(() => import('../tapes/TapesUnit')), extra: true },
  { path: '/tapes/review', screen: L(() => import('../tapes/TapesReview')), extra: true },
  { path: '/tapes/cards', screen: L(() => import('../tapes/TapesCards')), extra: true },
  { path: '/tapes/cards/:n', screen: L(() => import('../tapes/TapesCards')), extra: true },
  { path: '/tapes/reading/:n', screen: L(() => import('../tapes/TapesReading')), extra: true },
  { path: '/tapes/tone-drill', screen: L(() => import('../tapes/TapesReading').then((m) => ({ default: m.ToneDrill }))), extra: true },

  // The night ride (a test of the look and feel; it writes no progress)
  ...(import.meta.env.DEV ? [{ path: '/story-preview', screen: L(() => import('../night/story/Preview')), chrome: 'none' as const, extra: true as const }] : []),
  { path: '/night-ride', screen: L(() => import('../night/Night')), chrome: 'none', extra: true },

  // Animations
  { path: '/anim', screen: L(() => import('../anim/Catalogue')) },
];
