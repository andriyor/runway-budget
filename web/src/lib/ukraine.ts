// Ukrainian figures to set your own against, so a number on its own does not feel like failing.
// shortcut: typed in by hand, update them when Derzhstat publishes a newer month.

// Derzhstat, October 2026: average gross salary of a full-time employee, in UAH
export const AVERAGE_SALARY = 33_502
export const REGION_SALARY: Record<string, number> = {
  Вінницька: 28_439,
  Волинська: 28_531,
  Дніпропетровська: 31_620,
  Донецька: 33_346,
  Житомирська: 26_834,
  Закарпатська: 30_168,
  Запорізька: 30_264,
  'Івано-Франківська': 27_024,
  Київська: 34_049,
  Кіровоградська: 24_125,
  Луганська: 38_665,
  Львівська: 32_990,
  Миколаївська: 31_522,
  Одеська: 26_403,
  Полтавська: 27_936,
  Рівненська: 30_559,
  Сумська: 27_136,
  Тернопільська: 25_410,
  Харківська: 27_389,
  Херсонська: 29_496,
  Хмельницька: 27_974,
  Черкаська: 27_763,
  Чернівецька: 24_807,
  Чернігівська: 25_425,
  'м. Київ': 50_229,
}
export const DEFAULT_REGION = 'Черкаська'
// what arrives on the card: 18% income tax and 5% military levy taken
export const AFTER_TAX = 0.77
// Viber survey, June 2026: share of Ukrainians who put nothing aside
export const SAVE_NOTHING = 0.62

export const SOURCES =
  'Average salary: Derzhstat, October 2026, for Ukraine (occupied territories not counted) and for each region, before tax, shown here after 23% tax. ' +
  'An average, so pulled up by the highest pay: most people earn less than it. ' +
  'Savers: Viber survey of about 20,000 Ukrainians, June 2026.'
