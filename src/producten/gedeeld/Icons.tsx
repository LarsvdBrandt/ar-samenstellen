import type { ReactElement, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function base({ size = 20, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...rest,
  }
}

export const CheckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m20 6-11 11-5-5" />
  </svg>
)

export const GrafiekIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
)

export const AgendaIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
)

export const CloseIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

export const ArrowRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)

export const ChevronLeftIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m15 6-6 6 6 6" />
  </svg>
)

export const ChevronRightIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
)

export const ChevronDownIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
)

export const PhoneIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .3 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z" />
  </svg>
)

export const MailIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="2" y="4" width="20" height="16" rx="2" />
    <path d="m2 7 10 6 10-6" />
  </svg>
)

/*
 * Een ronde ballon met het staartje linksonder en een hoorn erin: de vorm
 * waaraan iedereen WhatsApp herkent, in dezelfde lijnstijl als de rest. De
 * hoorn is `PhoneIcon`, verkleind en gevuld.
 */
export const WhatsappIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    <path
      transform="translate(7 7) scale(0.42)"
      fill="currentColor"
      stroke="none"
      d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .3 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"
    />
  </svg>
)

/** Het camerabeeld van Instagram: afgerond vierkant, lens en flitser. */
export const InstagramIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
    <path d="M17.5 6.5h.01" />
  </svg>
)

export const MapPinIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

export const ClockIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
)

export const EuroIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M18 6.5A6.5 6.5 0 0 0 7.5 12 6.5 6.5 0 0 0 18 17.5" />
    <path d="M4 10h8M4 14h8" />
  </svg>
)

export const ShieldIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

export const InfoIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
)

export const StarIcon = ({ size = 16, ...rest }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden
    {...rest}
  >
    <path d="m12 2 3 6.6 7 .9-5.2 4.9 1.4 7L12 18l-6.2 3.4 1.4-7L2 9.5l7-.9L12 2Z" />
  </svg>
)

/* ------------------------------------------------------------- diensten -- */

export const AanbouwIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 20V9l6-5 6 5v11" />
    <path d="M15 20v-7h6v7" />
    <path d="M2 20h20" />
    <path d="M8 20v-5h3v5" />
  </svg>
)

/** Overkapping: een plat dak met opstand, op twee staanders. */
export const VerandaIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h16v3" />
    <path d="M2 9h20" />
    <path d="M6 9v11" />
    <path d="M18 9v11" />
    <path d="M2 20h20" />
  </svg>
)

export const DakkapelIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2 13 12 4l10 9" />
    <path d="M4 21v-6" />
    <path d="M20 21v-6" />
    <path d="M8.5 21v-8h7v8" />
    <path d="M2 21h20" />
    <path d="M12 13v3" />
  </svg>
)

export const VloerverwarmingIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 17h18" />
    <path d="M3 21h18" />
    <path d="M6 13V6a2.5 2.5 0 0 1 5 0v7" />
    <path d="M13 13V6a2.5 2.5 0 0 1 5 0v7" />
    <path d="M6 9h5M13 9h5" />
  </svg>
)

export const DakraamIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2 20 8 5h14l-6 15H2Z" />
    <path d="m7 12.5 9.5 0" />
    <path d="M12.5 6.5 7.5 19" />
  </svg>
)

export const SchuttingIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 21V8l3-3 3 3v13" />
    <path d="M14 21V8l3-3 3 3v13" />
    <path d="M2 11h20M2 16h20" />
  </svg>
)

/* Iconen bij de vier kwaliteitspunten op de homepagina. */

export const RulerIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="m14.5 2.5 7 7L9.5 21.5l-7-7L14.5 2.5Z" />
    <path d="m11 6 2 2M8.5 8.5l2 2M6 11l2 2M15.5 8.5l-2-2" />
  </svg>
)

export const TruckIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2 6h11v11H2z" />
    <path d="M13 10h4l4 4v3h-8" />
    <circle cx="7" cy="18.5" r="1.8" />
    <circle cx="17" cy="18.5" r="1.8" />
  </svg>
)

export const TagIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 3h8l10 10-8 8L3 11V3Z" />
    <circle cx="7.5" cy="7.5" r="1.4" />
  </svg>
)

export const PeopleIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 5.4a3.2 3.2 0 0 1 0 5.2" />
    <path d="M17.5 14.2A6.5 6.5 0 0 1 21.5 20" />
  </svg>
)

export const SendIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M21 3 10.5 13.5" />
    <path d="M21 3l-6.8 18-3.7-7.5L3 9.8 21 3Z" />
  </svg>
)

export const UserIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  </svg>
)

export const PenIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m14.5 5.5 4 4" />
  </svg>
)

export const CopyIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
  </svg>
)

export const PlusIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
)

export const TrashIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 6h16" />
    <path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6" />
    <path d="M6.5 6 7.5 20a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4L17.5 6" />
    <path d="M10.5 10.5v6M13.5 10.5v6" />
  </svg>
)

/* Gesloten slotje: het model staat vast. */
export const LockIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
  </svg>
)

/* Open slotje: het model volgt de muis. De beugel staat scheef en open. */
export const LockOpenIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
    <path d="M8 10.5V7a4 4 0 0 1 7.7-1.5" />
  </svg>
)

export const SearchIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.6-3.6" />
  </svg>
)

/* Tegen de klok in: terugdraaien naar hoe het was. */
export const RotateIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
)

export const BasketIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M3 6h18l-1.6 12.2a2 2 0 0 1-2 1.8H6.6a2 2 0 0 1-2-1.8L3 6Z" />
    <path d="M8.5 6V4.5a3.5 3.5 0 0 1 7 0V6" />
  </svg>
)

export const KozijnIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="1" />
    <path d="M12 4v16" />
    <path d="M3 12h18" />
  </svg>
)

export const DeurIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17" />
    <path d="M4 21h16" />
    <circle cx="14.5" cy="12" r="1" />
  </svg>
)

export const SchuifdeurIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <rect x="2" y="4" width="20" height="16" rx="1" />
    <path d="M12 4v16" />
    <path d="M8 11v2" />
    <path d="M16 11v2" />
  </svg>
)

export const AccessoiresIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" />
  </svg>
)

export const EnergieIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
  </svg>
)

/* --------------------------------------------------- plaatsing in de woning -- */

/*
 * De verdiepingen: één huis, met de laag waar het om gaat als vlak.
 *
 * Eerste opzet markeerde de laag met een dikkere lijn. Op 28 pixels is dat
 * verschil er niet: je zag drie huizen die alle drie hetzelfde leken. Een
 * gevuld vlak leest wél in één oogopslag, ook naast elkaar in een rij. De
 * zolder krijgt het dak in plaats van een band — dat is waar een zolder zit, en
 * het maakt de drie stappen van beneden naar boven meteen af.
 */
const Huis = ({ laag, ...p }: IconProps & { laag: 'begane-grond' | 'verdieping' | 'zolder' }) => (
  <svg {...base(p)}>
    {laag === 'zolder' ? (
      <path d="M12 2.5 21.5 10.5H2.5Z" fill="currentColor" stroke="currentColor" />
    ) : (
      <path d="M2.5 10.5 12 2.5l9.5 8" />
    )}
    <path d="M4.5 10.5v11h15v-11" />
    <path d="M4.5 16h15" />
    {laag === 'begane-grond' && (
      <rect x="5.4" y="16.9" width="13.2" height="3.7" fill="currentColor" stroke="none" />
    )}
    {laag === 'verdieping' && (
      <rect x="5.4" y="11.4" width="13.2" height="3.7" fill="currentColor" stroke="none" />
    )}
  </svg>
)

/* Kelder (inmeting, Casper 9-12-2026): het huis op een maaiveld, de laag eronder als vlak. */
export const KelderIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M4 7.5 12 2l8 5.5" />
    <path d="M5.5 7v8.5h13V7" />
    <path d="M2 15.5h20" />
    <rect x="5.5" y="17" width="13" height="4.5" fill="currentColor" stroke="none" />
  </svg>
)

/* 2e verdieping (inmeting): drie lagen, de bovenste als vlak. */
export const TweedeVerdiepingIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2.5 8.5 12 2.5l9.5 6" />
    <path d="M4.5 8.5v13h15v-13" />
    <path d="M4.5 13h15" />
    <path d="M4.5 17.5h15" />
    <rect x="5.4" y="9.4" width="13.2" height="2.7" fill="currentColor" stroke="none" />
  </svg>
)

/* Dak als plek (inmeting): een schuin dakvlak met een dakraam. */
export const DakIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2.5 19.5 9 5.5h12.5l-6.5 14Z" />
    <path d="M11.2 10h4.6l-2.4 5.2H8.8Z" fill="currentColor" stroke="none" />
  </svg>
)

export const BeganeGrondIcon = (p: IconProps) => <Huis laag="begane-grond" {...p} />
export const EersteVerdiepingIcon = (p: IconProps) => <Huis laag="verdieping" {...p} />
export const ZolderIcon = (p: IconProps) => <Huis laag="zolder" {...p} />

export const GarageIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <path d="M2.5 10.5 12 4l9.5 6.5" />
    <path d="M4.5 21.5v-11h15v11" />
    {/* De kanteldeur: drie panelen, het herkenbaarste aan een garage. */}
    <path d="M7.5 21.5v-8h9v8" />
    <path d="M7.5 16.5h9" />
    <path d="M7.5 19h9" />
  </svg>
)

export const OverigIcon = (p: IconProps) => (
  <svg {...base(p)}>
    <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
  </svg>
)

/*
 * De gevels: de plattegrond van bovenaf, met de gekozen zijde als balk.
 *
 * Van bovenaf gezien is de enige weergave waarin "links" en "rechts" niet van
 * je standpunt afhangen. Het pijltje boven de plattegrond wijst naar de
 * voorgevel — zonder dat vaste punt is een vierkant met een dikke zijde nog
 * steeds raden vanaf welke kant je kijkt, en zijn links en rechts inwisselbaar.
 *
 * De zijde is een gevuld vlak en geen dikke lijn: op deze maat is dat het
 * verschil tussen zien en turen.
 */
const Plattegrond = ({
  zijde,
  ...p
}: IconProps & { zijde: 'voor' | 'achter' | 'links' | 'rechts' }) => (
  <svg {...base(p)}>
    {/* Het pijltje wijst naar de straatkant, zodat links en rechts vastliggen. */}
    <path d="M12 2v3.4M9.8 3.9 12 6.1l2.2-2.2" />
    <rect x="2.5" y="8" width="19" height="13.5" rx="1.4" />
    {zijde === 'voor' && <rect x="2.5" y="8" width="19" height="4" fill="currentColor" stroke="none" />}
    {zijde === 'achter' && <rect x="2.5" y="17.5" width="19" height="4" fill="currentColor" stroke="none" />}
    {zijde === 'links' && <rect x="2.5" y="8" width="4" height="13.5" fill="currentColor" stroke="none" />}
    {zijde === 'rechts' && <rect x="17.5" y="8" width="4" height="13.5" fill="currentColor" stroke="none" />}
  </svg>
)

export const VoorgevelIcon = (p: IconProps) => <Plattegrond zijde="voor" {...p} />
export const AchtergevelIcon = (p: IconProps) => <Plattegrond zijde="achter" {...p} />
export const ZijgevelLinksIcon = (p: IconProps) => <Plattegrond zijde="links" {...p} />
export const ZijgevelRechtsIcon = (p: IconProps) => <Plattegrond zijde="rechts" {...p} />

/** Sleutels van de iconen bij de plaatsingsvragen; zie src/configurator/plaatsing.ts. */
export type PlaatsingIconName =
  | 'begane-grond'
  | 'eerste-verdieping'
  | 'zolder'
  | 'dakkapel'
  | 'garage'
  | 'aanbouw'
  | 'overig'
  | 'voorgevel'
  | 'achtergevel'
  | 'zijgevel-links'
  | 'zijgevel-rechts'
  | 'kelder'
  | 'tweede-verdieping'
  | 'dak'

const plaatsingIcons: Record<PlaatsingIconName, (p: IconProps) => ReactElement> = {
  'begane-grond': BeganeGrondIcon,
  'eerste-verdieping': EersteVerdiepingIcon,
  zolder: ZolderIcon,
  dakkapel: DakkapelIcon,
  garage: GarageIcon,
  aanbouw: AanbouwIcon,
  overig: OverigIcon,
  voorgevel: VoorgevelIcon,
  achtergevel: AchtergevelIcon,
  'zijgevel-links': ZijgevelLinksIcon,
  'zijgevel-rechts': ZijgevelRechtsIcon,
  kelder: KelderIcon,
  'tweede-verdieping': TweedeVerdiepingIcon,
  dak: DakIcon,
}

export function PlaatsingIcon({ name, ...rest }: IconProps & { name: PlaatsingIconName }) {
  const Component = plaatsingIcons[name]
  return <Component {...rest} />
}

/* ------------------------------------------------------- soort woning -- */

/*
 * Zes antwoorden, herkenbaar aan hun buren.
 *
 * Een rijtjeshuis en een hoekwoning zijn allebei één huis; het verschil zit in
 * wat ernaast staat. Daarom staan de buren er in dunne lijn bij en is de woning
 * waar het om gaat een gevuld vlak — hetzelfde onderscheid dat de verdiepingen
 * hierboven maken, en op deze maat het enige dat in één oogopslag werkt.
 *
 * De VvE valt buiten die reeks: dat gaat niet over de vorm van één woning maar
 * over het hele complex. Vandaar twee blokken naast elkaar met één gedeelde
 * entree. Een breder blok met meer ramen was op deze maat te veel het
 * appartement hiernaast; twee gebouwen zijn in één oogopslag iets anders.
 */
const Woning = ({
  soort,
  ...p
}: IconProps & {
  soort:
    | 'appartement'
    | 'rijtjeshuis'
    | 'hoekwoning'
    | 'twee-onder-een-kap'
    | 'vrijstaand'
    | 'vve'
}) => (
  <svg {...base(p)}>
    {soort === 'vve' ? (
      <>
        {/* Twee blokken naast elkaar: een complex, niet één woning erin. Eén
            gedeelde entree, want dat is wat een VvE ervan maakt. */}
        <rect x="3" y="6.5" width="8.5" height="14" />
        <rect x="12.5" y="9.5" width="9" height="11" />
        <path d="M2.5 20.5h19" />
        <rect x="4.7" y="9" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="7.9" y="9" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="4.7" y="12.8" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="7.9" y="12.8" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="14.3" y="12" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="17.5" y="12" width="2.4" height="2.2" fill="currentColor" stroke="none" />
        <rect x="5.9" y="16.5" width="3" height="4" fill="currentColor" stroke="none" />
      </>
    ) : soort === 'appartement' ? (
      <>
        {/* Een blok met ramen: geen dak, want dat heeft een flat ook niet. */}
        <rect x="5.5" y="3.5" width="13" height="17" />
        <path d="M3.5 20.5h17" />
        <rect x="8" y="6.5" width="3" height="2.6" fill="currentColor" stroke="none" />
        <rect x="13" y="6.5" width="3" height="2.6" fill="currentColor" stroke="none" />
        <rect x="8" y="11.5" width="3" height="2.6" fill="currentColor" stroke="none" />
        <rect x="13" y="11.5" width="3" height="2.6" fill="currentColor" stroke="none" />
        <rect x="10" y="16.5" width="4" height="4" fill="currentColor" stroke="none" />
      </>
    ) : (
      <>
        {/* De buren, in dunne lijn: links, rechts, of allebei geen. */}
        {(soort === 'rijtjeshuis' || soort === 'hoekwoning') && (
          <path d="M2.5 12.5 6 9.2l3.5 3.3v8H2.5Z" opacity="0.4" />
        )}
        {(soort === 'rijtjeshuis' || soort === 'twee-onder-een-kap') && (
          <path d="M14.5 12.5 18 9.2l3.5 3.3v8h-7Z" opacity={soort === 'rijtjeshuis' ? 0.4 : 1} />
        )}

        {/* De woning zelf, in het midden en met een gevulde deur. */}
        <path d="M8.2 12 12 8.4l3.8 3.6" />
        <path d="M9.4 12v8.5h5.2V12" />
        <rect x="11" y="15.5" width="2" height="5" fill="currentColor" stroke="none" />
        <path d="M2.5 20.5h19" />
      </>
    )}
  </svg>
)

export type WoningIconName =
  | 'appartement'
  | 'rijtjeshuis'
  | 'hoekwoning'
  | 'twee-onder-een-kap'
  | 'vrijstaand'
  | 'vve'

export function WoningIcon({ name, ...rest }: IconProps & { name: WoningIconName }) {
  return <Woning soort={name} {...rest} />
}
