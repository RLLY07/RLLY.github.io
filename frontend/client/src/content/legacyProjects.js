export const legacyProjectSeeds = [
  {
    titel: 'Klascompas',
    categorie: 'Webapplicatie',
    datum: '2025-01-01T00:00:00',
    beschrijving: [
      'Een rustige digitale plek waar leerlingen en docenten overzicht houden op alles wat een schooldag vraagt.',
      'De opdracht: Ontwerp een oplossing die hulpvragen in de klas inzichtelijk maakt, zodat leerlingen niet onnodig hoeven te wachten en leraren hun aandacht eerlijker en efficiënter kunnen verdelen.',
      'Projectomschrijving: Klascompas brengt schoolwerk, planning en communicatie samen in een rustige digitale omgeving. Het doel is leerlingen te helpen focussen op wat nu belangrijk is.',
      'Mijn rol: Onderzoek, interfaceontwerp, front-end en back-end development.',
    ].join('\n\n'),
    gitHubUrl: null,
  },
  {
    titel: 'The Hague Heights',
    categorie: 'Desktop app',
    datum: '2026-01-01T00:00:00',
    beschrijving: [
      'Een simulatieomgeving voor het testen van verschillende hotel layouts en risicoscenario’s.',
      'De opdracht: Ontwerp een desktopapplicatie die verschillende hotel layouts kan simuleren en scenario’s met risico’s inzichtelijk maakt.',
      'Projectomschrijving: The Hague Heights is een concept voor een desktopapplicatie die verschillende hotelindelingen simuleert. De app vergelijkt scenario’s en laat zien hoe layoutkeuzes gebruik, efficiëntie en risico’s beïnvloeden. De tool richt zich op realistische bedrijfs- en operationele variaties, zodat ontwerpkeuzes beter onderbouwd kunnen worden op basis van flow, capaciteit en potentiële risico’s.',
      'Mijn rol: Concept, interface-ontwerp en productdenken.',
    ].join('\n\n'),
    gitHubUrl: null,
  },
]

const presentations = {
  klascompas: {
    yearOnly: true,
    cardImage: '/images/kclogo.png',
    cardImageAlt: 'Logo van Klascompas',
    detailImage: '/images/kclogo2.png',
    detailImageAlt: 'Klascompas-logo',
    tags: ['Research', 'UX/UI', 'Frontend', 'Backend'],
  },
  'the hague heights': {
    yearOnly: true,
    cardImage: '/images/The_Hague_Heights_logo.png',
    cardImageAlt: 'Logo van The Hague Heights',
    detailImage: '/images/The_Hague_Heights_wide.png',
    detailImageAlt: 'The Hague Heights-logo',
    tags: ['Simulation', 'UX/UI', 'Java'],
  },
}

export function getLegacyProjectPresentation(title) {
  return presentations[String(title ?? '').trim().toLowerCase()] ?? null
}
