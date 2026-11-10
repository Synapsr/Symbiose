import type { Locale } from '@symbiose/shared';

/**
 * Where Symbiose's health figures come from: every limit, goal and threshold
 * the app computes or the AI is told to follow, with the published source and
 * a link to it (App Review guideline 1.4.1 asks for citations, easy to find).
 * Shown by « Sources » (src/app/references.tsx) and at the end of the PDF report.
 * When a figure changes in packages/shared or in the AI prompts, change it here too.
 */

type Words = Record<Locale, string>;

export interface Reference {
  /** What the app does with it, in a few words. */
  claim: Words;
  /** The same without energy or calories, for people who hid them; absent when `claim` has none. */
  quiet?: Words;
  /** Only about calories: left out when they are hidden. */
  calories?: true;
  /** Who, what, when: « OMS, Guideline: sugars intake for adults and children (2015) ». */
  source: Words;
  url: string;
}

export interface ReferenceTopic {
  id: string;
  title: Words;
  items: Reference[];
}

export const REFERENCES: ReferenceTopic[] = [
  {
    id: 'sugars',
    title: { fr: 'Sucres', en: 'Sugars' },
    items: [
      {
        claim: {
          fr: 'Sucres ajoutés : moins de 10 % de l’énergie de la journée (environ 50 g pour un adulte), idéalement moins de 5 % (25 g).',
          en: 'Added sugars: under 10% of the day’s energy (about 50 g for an adult), ideally under 5% (25 g).',
        },
        quiet: { fr: 'Sucres ajoutés : environ 50 g par jour au plus pour un adulte, idéalement 25 g.', en: 'Added sugars: about 50 g a day at most for an adult, ideally 25 g.' },
        source: { fr: 'OMS, Guideline: sugars intake for adults and children (2015)', en: 'WHO, Guideline: sugars intake for adults and children (2015)' },
        url: 'https://www.who.int/publications/i/item/9789241549028',
      },
      {
        claim: { fr: 'Sucres totaux : 90 g par jour, l’apport de référence d’un adulte (2 000 kcal).', en: 'Total sugars: 90 g a day, an adult’s reference intake (2,000 kcal).' },
        quiet: { fr: 'Sucres totaux : 90 g par jour, l’apport de référence d’un adulte.', en: 'Total sugars: 90 g a day, an adult’s reference intake.' },
        source: { fr: 'Règlement (UE) n° 1169/2011, annexe XIII', en: 'Regulation (EU) No 1169/2011, Annex XIII' },
        url: 'https://eur-lex.europa.eu/eli/reg/2011/1169/oj',
      },
      {
        claim: { fr: 'Mode glycémie : environ 45 à 60 g de glucides par repas, 15 à 20 g par en-cas, comme point de départ.', en: 'Blood-sugar mode: about 45 to 60 g of carbs per meal, 15 to 20 g per snack, as a starting point.' },
        source: { fr: 'HealthLink BC, Diabetes: Counting Carbs (2023)', en: 'HealthLink BC, Diabetes: Counting Carbs (2023)' },
        url: 'https://www.healthlinkbc.ca/healthwise/diabetes-counting-carbs',
      },
    ],
  },
  {
    id: 'energy',
    title: { fr: 'Alimentation', en: 'Nutrition' },
    items: [
      {
        claim: { fr: 'Dépense au repos : équation de Mifflin–St Jeor.', en: 'Resting energy: the Mifflin–St Jeor equation.' },
        calories: true,
        source: { fr: 'Mifflin et al., American Journal of Clinical Nutrition (1990)', en: 'Mifflin et al., American Journal of Clinical Nutrition (1990)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/',
      },
      {
        claim: {
          fr: 'Dépense mesurée : environ 7 700 kcal par kilo perdu ou pris, une approximation, plus juste quand la masse grasse est élevée.',
          en: 'Measured expenditure: about 7,700 kcal per kilo lost or gained, an approximation, closest with more body fat.',
        },
        calories: true,
        source: { fr: 'Hall, International Journal of Obesity (2008)', en: 'Hall, International Journal of Obesity (2008)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/17848938/',
      },
      {
        claim: { fr: 'Glucides : 45 à 60 % de l’énergie ; fibres : au moins 25 g par jour.', en: 'Carbohydrates: 45 to 60% of energy; fibre: at least 25 g a day.' },
        quiet: { fr: 'Fibres : au moins 25 g par jour.', en: 'Fibre: at least 25 g a day.' },
        source: { fr: 'EFSA, valeurs de référence pour les glucides et les fibres (2010)', en: 'EFSA, dietary reference values for carbohydrates and dietary fibre (2010)' },
        url: 'https://doi.org/10.2903/j.efsa.2010.1462',
      },
      {
        claim: { fr: 'Fibres : 30 g par jour ; glucides : au plus 55 % de l’énergie.', en: 'Fibre: 30 g a day; carbohydrates: at most 55% of energy.' },
        quiet: { fr: 'Fibres : 30 g par jour.', en: 'Fibre: 30 g a day.' },
        source: { fr: 'Anses, Actualisation des repères du PNNS (2016)', en: 'Anses (France), update of the national nutrition guidelines (2016)' },
        url: 'https://www.anses.fr/fr/system/files/NUT2012SA0103Ra-1.pdf',
      },
      {
        claim: { fr: 'Fibres : 14 g pour 1 000 kcal.', en: 'Fibre: 14 g per 1,000 kcal.' },
        calories: true,
        source: { fr: 'Dietary Guidelines for Americans 2020–2025', en: 'Dietary Guidelines for Americans 2020–2025' },
        url: 'https://www.dietaryguidelines.gov/',
      },
      {
        claim: { fr: 'Graisses saturées : moins de 10 % de l’énergie.', en: 'Saturated fat: under 10% of energy.' },
        quiet: { fr: 'Graisses saturées : une vingtaine de grammes par jour au plus pour un adulte.', en: 'Saturated fat: about 20 g a day at most for an adult.' },
        source: { fr: 'OMS, Saturated fatty acid and trans-fatty acid intake for adults and children (2023)', en: 'WHO, Saturated fatty acid and trans-fatty acid intake for adults and children (2023)' },
        url: 'https://www.who.int/publications/i/item/9789240073630',
      },
      {
        claim: { fr: 'Sel : moins de 5 g par jour (2 000 mg de sodium).', en: 'Salt: under 5 g a day (2,000 mg of sodium).' },
        source: { fr: 'OMS, Guideline: sodium intake for adults and children (2012)', en: 'WHO, Guideline: sodium intake for adults and children (2012)' },
        url: 'https://www.who.int/publications/i/item/9789241504836',
      },
      {
        claim: { fr: 'Protéines : 0,83 g par kilo et par jour au minimum.', en: 'Protein: at least 0.83 g per kilo a day.' },
        source: { fr: 'EFSA, valeurs de référence pour les protéines (2012)', en: 'EFSA, dietary reference values for protein (2012)' },
        url: 'https://doi.org/10.2903/j.efsa.2012.2557',
      },
      {
        claim: { fr: 'Protéines : 1,4 à 2 g par kilo pour garder ou gagner du muscle.', en: 'Protein: 1.4 to 2 g per kilo to keep or build muscle.' },
        source: { fr: 'ISSN, prise de position sur les protéines et l’exercice (2017)', en: 'ISSN Position Stand: protein and exercise (2017)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/28642676/',
      },
    ],
  },
  {
    id: 'activity',
    title: { fr: 'Activité', en: 'Activity' },
    items: [
      {
        claim: { fr: 'Au moins 150 minutes d’activité modérée par semaine.', en: 'At least 150 minutes of moderate activity a week.' },
        source: { fr: 'OMS, Guidelines on physical activity and sedentary behaviour (2020)', en: 'WHO, Guidelines on physical activity and sedentary behaviour (2020)' },
        url: 'https://www.who.int/publications/i/item/9789240015128',
      },
    ],
  },
  {
    id: 'body',
    title: { fr: 'Tension, sommeil, eau, digestion', en: 'Blood pressure, sleep, water, digestion' },
    items: [
      {
        claim: { fr: 'Catégories de tension et seuils (140/90 mmHg au cabinet).', en: 'Blood pressure categories and thresholds (140/90 mmHg in the office).' },
        source: { fr: 'ESC/ESH, recommandations sur l’hypertension artérielle (2018)', en: 'ESC/ESH Guidelines for the management of arterial hypertension (2018)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/30165516/',
      },
      {
        claim: { fr: 'Sommeil : au moins 7 heures par nuit pour un adulte.', en: 'Sleep: at least 7 hours a night for an adult.' },
        source: { fr: 'AASM et Sleep Research Society (2015)', en: 'AASM and Sleep Research Society (2015)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/25979105/',
      },
      {
        claim: { fr: 'Eau : 2,0 L par jour (femmes) et 2,5 L (hommes), boissons et aliments compris.', en: 'Water: 2.0 L a day (women) and 2.5 L (men), drinks and food together.' },
        source: { fr: 'EFSA, valeurs de référence pour l’eau (2010)', en: 'EFSA, dietary reference values for water (2010)' },
        url: 'https://doi.org/10.2903/j.efsa.2010.1459',
      },
      {
        claim: { fr: 'Transit : l’échelle de Bristol.', en: 'Bowel movements: the Bristol stool scale.' },
        source: { fr: 'Lewis et Heaton, Scandinavian Journal of Gastroenterology (1997)', en: 'Lewis and Heaton, Scandinavian Journal of Gastroenterology (1997)' },
        url: 'https://pubmed.ncbi.nlm.nih.gov/9299672/',
      },
    ],
  },
];

/** The topics as someone sees them: without the calorie-only sources, and in grams rather than energy, when calories are hidden. */
export function referencesFor(hideCalories: boolean): ReferenceTopic[] {
  if (!hideCalories) return REFERENCES;
  return REFERENCES.map((topic) => ({ ...topic, items: topic.items.filter((item) => !item.calories).map((item) => (item.quiet ? { ...item, claim: item.quiet } : item)) })).filter((topic) => topic.items.length);
}
