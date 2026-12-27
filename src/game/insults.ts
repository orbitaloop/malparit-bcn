/** The insult collection (the player completes it like a sticker album) and every other spoken line of the street.
 *  Pure data plus the picking logic, no import, so that pipeline/voices.py can read it through Node.
 *  Adding or changing a line: edit here, then run `.venv/bin/python pipeline/voices.py` (only changed lines are rendered)
 *  and, for the picture of its link, `node tools/insult-cards.mjs <id>`. */
import { NOTES } from './insult-notes.ts'
export type Lang = 'ca' | 'es' | 'fr' | 'en' | 'de' | 'it'
export type UiLang = 'fr' | 'en' | 'es' | 'ca'
export type Archetype = 'local' | 'elder' | 'tourist' | 'business' | 'worker' | 'waiter' | 'party' | 'sport' | 'police'
export type Rarity = 'commun' | 'rare' | 'epique' | 'legendaire'
export type InsultContext = 'sidewalk' | 'repeat' | 'near' | 'bike' | 'scooter' | 'fall' | 'police' | 'terrace'
export interface Insult {
  id: string; lang: Lang; text: string
  /** meaning in the four UI languages (in the insult's own language: a plain gloss) */
  translation: Record<UiLang, string>
  note?: Record<UiLang, string>
  /** 1 = brushed at walking pace, 5 = flew over the terrace */
  level: 1 | 2 | 3 | 4 | 5
  rarity: Rarity; who: Archetype[]; context?: InsultContext[]
}
export type LineKind = 'police_stop' | 'police_fine' | 'police_chase' | 'police_down' | 'police_lost' | 'taxi' | 'waiter' | 'near' | 'gasp' | 'scream' | 'player_fall' | 'player_answer' | 'player_hit' | 'player_water' | 'courtesy'
/** Lines that are spoken but not collected */
export interface StreetLine { id: string; kind: LineKind; lang: Lang; text: string; translation: Record<UiLang, string>; who?: Archetype[] }

type Tr = [fr: string, en: string, es: string, ca: string]
type Row = [id: string, text: string, tr: Tr, level: 1 | 2 | 3 | 4 | 5, rarity: 'c' | 'r' | 'e' | 'l', who: string, ctx?: string, note?: string]
const RAR: Record<string, Rarity> = { c: 'commun', r: 'rare', e: 'epique', l: 'legendaire' }
const T = ([fr, en, es, ca]: Tr) => ({ fr: nb(fr), en, es, ca })
/** French spaces before ! ? : ; and inside « » never start a line */
function nb(s: string) { return s.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') }
const rows = (lang: Lang, a: Row[]): Insult[] => a.map(([id, text, tr, level, r, who, ctx, note]) => ({
  id: `${lang}_${id}`, lang, text: lang === 'fr' ? nb(text) : text, translation: T(tr), level, rarity: RAR[r], who: who.split(' ') as Archetype[],
  ...(ctx ? { context: ctx.split(' ') as InsultContext[] } : {}), ...(note ? { note: T([note, ...(NOTES[`${lang}_${id}`] ?? [note, note, note])]) } : {}),
}))

// ---------------------------------------------------------------------------------------------------------------- Catalan
const CA = rows('ca', [
  ['malparit', 'Malparit!', ['Mal né !', 'You bastard!', '¡Malnacido!', 'Nascut de mala manera'], 4, 'c', 'local elder worker waiter party', '', 'Mot à mot « mal accouché ». Le roi des insultes catalanes, et le titre de ce jeu.'],
  ['quoniam', 'Tros de quòniam!', ['Espèce de quoniam !', 'You great quoniam!', '¡Pedazo de quoniam!', 'Beneit solemne'], 3, 'e', 'local elder', '', 'Du latin « quoniam » (puisque), entendu à la messe sans rien y comprendre. Une insulte en latin, la grande classe.'],
  ['capsigrany', 'Capsigrany!', ['Tête de pois chiche !', 'Chickpea-head!', '¡Cabeza de garbanzo!', 'Curt d’enteniment'], 2, 'c', 'local elder worker waiter', '', 'C’est aussi le nom d’un oiseau, la pie-grièche. L’oiseau n’a rien demandé.'],
  ['cap_de_suro', 'Cap de suro!', ['Tête de liège !', 'Cork-head!', '¡Cabeza de corcho!', 'Té el cap buit i flota'], 2, 'c', 'local elder worker', '', 'Le liège, spécialité catalane : léger, creux, et ça flotte.'],
  ['ves_a_cagar', 'Ves a cagar!', ['Va chier !', 'Go and have a crap!', '¡Vete a cagar!', 'Invitació a marxar'], 4, 'c', 'local worker waiter party', '', 'Dans un pays qui met un bonhomme accroupi dans la crèche de Noël, c’est presque une bénédiction.'],
  ['cagar_via', 'Ves a cagar a la via!', ['Va chier sur la voie ferrée !', 'Go and crap on the railway line!', '¡Vete a cagar a la vía!', 'Ben lluny, i que passi el tren'], 5, 'r', 'local worker', '', 'Version ferroviaire. Avec les retards de Rodalies, on a tout son temps.'],
  ['bandarra', 'Bandarra!', ['Fripouille !', 'You rascal!', '¡Granuja!', 'Murri, pocavergonya'], 2, 'c', 'local elder waiter'],
  ['tanoca', 'Tanoca!', ['Bêta !', 'Silly goose!', '¡Bobo!', 'Beneit, curt de gambals'], 1, 'c', 'local elder'],
  ['que_et_bombin', 'Que et bombin!', ['Va te faire regonfler !', 'Go and get inflated!', '¡Que te zurzan!', 'Que et manxin'], 4, 'c', 'local worker waiter party', '', 'Mot à mot « qu’on te gonfle à la pompe ». Tellement adapté à un deux-roues que c’en est louche.'],
  ['collons', 'Collons!', ['Couilles !', 'Bollocks!', '¡Cojones!', 'Exclamació multiús'], 3, 'c', 'local worker waiter party', 'near'],
  ['llet', 'Em cago en la llet!', ['Je chie dans le lait !', 'I crap in the milk!', '¡Me cago en la leche!', 'Renec amb lactosa'], 5, 'c', 'local worker elder waiter', '', 'Il existe une version complète, avec la mère qui a donné le lait. On est restés polis.'],
  ['sapastre', 'Sapastre!', ['Gougnafier !', 'You bungler!', '¡Chapucero!', 'Qui ho fa tot malament'], 2, 'c', 'elder local business'],
  ['torracollons', 'Torracollons!', ['Casse-couilles !', 'Ball-toaster!', '¡Tocapelotas!', 'Pesat com ell sol'], 3, 'c', 'local worker waiter party', 'repeat', 'Mot à mot « grille-couilles ». Le petit électroménager de l’injure.'],
  ['poca_solta', 'Poca-solta!', ['Écervelé !', 'You scatterbrain!', '¡Insensato!', 'Sense solta ni volta'], 1, 'c', 'elder business local'],
  ['gamarus', 'Gamarús!', ['Vieille chouette !', 'You dozy owl!', '¡Empanado!', 'Encantat com un mussol'], 2, 'c', 'local elder', '', 'Le gamarús est une chouette hulotte. Regard fixe, aucune réaction : comme toi au guidon.'],
  ['cagallo', 'Cagalló!', ['Petite crotte !', 'You little turd!', '¡Cagarruta!', 'Caca de cabra'], 2, 'r', 'elder local', '', 'Une crotte de chèvre, format olive.'],
  ['bocamoll', 'Bocamoll!', ['Pipelette !', 'Blabbermouth!', '¡Bocazas!', 'Que no sap callar'], 1, 'r', 'local elder', 'repeat'],
  ['llepafils', 'Llepafils!', ['Chipoteur !', 'Picky eater!', '¡Tiquismiquis!', 'Primmirat a taula'], 1, 'r', 'waiter elder', 'terrace', 'Mot à mot « lèche-fils » : celui qui trie ses haricots verts.'],
  ['mala_pesta', 'Mala pesta!', ['La peste soit de toi !', 'A plague on you!', '¡Mala peste te lleve!', 'Maledicció de tota la vida'], 4, 'r', 'elder local'],
  ['tocacampanes', 'Tocacampanes!', ['Sonneur de cloches !', 'Bell-ringer!', '¡Botarate!', 'Persona sense formalitat'], 2, 'r', 'local elder', 'bike', 'Le type qui fait du bruit et rien d’autre. Ta sonnette n’arrange pas ton cas.'],
  ['tros_ase', 'Tros d’ase!', ['Espèce d’âne !', 'You donkey!', '¡Pedazo de asno!', 'Ruc de quatre potes'], 3, 'c', 'local elder worker'],
  ['que_ruc', 'Que n’ets, de ruc!', ['Quelle bourrique !', 'What a donkey you are!', '¡Pero qué burro eres!', 'Ruc sense remei'], 2, 'c', 'elder local waiter', '', 'Le ruc catalan est une race protégée. Toi non.'],
  ['ruc_encarrec', 'Ets més ruc que fet d’encàrrec!', ['Même sur commande, on n’en ferait pas un plus bête !', 'They couldn’t make a thicker one to order!', '¡Más burro, ni hecho de encargo!', 'Un ruc a mida'], 4, 'e', 'elder local', 'repeat'],
  ['cagamandurries', 'Cagamandúrries!', ['Chieur de mandolines !', 'Mandolin-crapper!', '¡Cagabandurrias!', 'Un no ningú, i a sobre pesat'], 3, 'e', 'elder local', '', 'La mandúrria est une sorte de mandoline. On préfère ne pas savoir.'],
  ['cagadubtes', 'Cagadubtes!', ['Chieur de doutes !', 'Doubt-crapper!', '¡Cagadudas!', 'Que no es decideix mai'], 2, 'r', 'business local', 'near', 'Pour l’éternel indécis. À gauche ? À droite ? Trop tard.'],
  ['pixapins', 'Pixapins!', ['Pisseur de pins !', 'Pine-tree pisser!', '¡Meapinos!', 'Barceloní de cap de setmana'], 2, 'e', 'local worker', '', 'Surnom des Barcelonais qui montent le week-end à la campagne et s’arrêtent au premier arbre.'],
  ['camacu', 'Camacu!', ['Touriste du dimanche !', 'Bloody townie!', '¡Dominguero!', 'El que ho troba tot «que maco»'], 1, 'l', 'local elder', '', 'De « que maco! » (que c’est joli !), ce que disent les Barcelonais devant la moindre vache.'],
  ['animal', 'Tros d’animal!', ['Espèce d’animal !', 'You animal!', '¡Pedazo de animal!', 'Bèstia peluda'], 5, 'c', 'local business worker elder'],
  ['bestia', 'Que n’ets, de bèstia!', ['Mais quelle brute !', 'What a brute!', '¡Qué bestia eres!', 'Sense miraments'], 5, 'c', 'local party sport'],
  ['desgraciat', 'Desgraciat!', ['Misérable !', 'You wretch!', '¡Desgraciado!', 'Mala persona'], 4, 'c', 'elder local worker waiter'],
  ['pocavergonya', 'Pocavergonya!', ['Sans-gêne !', 'Have you no shame?', '¡Sinvergüenza!', 'Cara dura amb rodes'], 2, 'c', 'elder business local waiter', 'sidewalk'],
  ['bretol', 'Brètol!', ['Voyou !', 'You lout!', '¡Gamberro!', 'Busca-raons'], 3, 'r', 'elder business'],
  ['galifardeu', 'Galifardeu!', ['Garnement !', 'You overgrown rascal!', '¡Mozalbete!', 'Xicot entremaliat'], 1, 'e', 'elder'],
  ['cap_de_trons', 'Cap de trons!', ['Tête brûlée !', 'Thunder-head!', '¡Cabeza loca!', 'Eixelebrat'], 2, 'r', 'elder local'],
  ['baliga_balaga', 'Baliga-balaga!', ['Zozo de première !', 'You utter flibbertigibbet!', '¡Tarambana!', 'Persona de poca confiança'], 2, 'l', 'elder', '', 'À dire vite, avec la main qui tourne. Ça ne veut presque rien dire et ça fait très mal.'],
  ['pelacanyes', 'Pelacanyes!', ['Va-nu-pieds !', 'You penniless nobody!', '¡Pelagatos!', 'Ni cinc a la butxaca'], 2, 'r', 'business elder', '', 'Mot à mot « éplucheur de roseaux » : métier d’avenir, vu les loyers.'],
  ['milhomes', 'Milhomes!', ['Gros bras !', 'Tough guy, are we?', '¡Fanfarrón!', 'Fatxenda de mena'], 2, 'r', 'local party elder', 'scooter', 'Il se croit fort comme mille hommes. Il est sur une trottinette.'],
  ['somiatruites', 'Somiatruites!', ['Rêveur d’omelettes !', 'Omelette-dreamer!', '¡Sueñatortillas!', 'Que viu als núvols'], 1, 'e', 'local waiter elder', 'near', 'Celui qui rêve de choses impossibles. Ici, l’impossible, c’est une omelette.'],
  ['titella', 'Titella!', ['Pantin !', 'You puppet!', '¡Títere!', 'Ninot de fira'], 2, 'c', 'local party'],
  ['babau', 'Babau!', ['Nigaud !', 'You simpleton!', '¡Bobalicón!', 'Beneitó'], 1, 'c', 'elder local'],
  ['talos', 'Talòs!', ['Lourdaud !', 'You blockhead!', '¡Tarugo!', 'Dur de closca'], 2, 'c', 'local worker elder'],
  ['beneit_cabas', 'Beneit del cabàs!', ['Benêt du cabas !', 'Simpleton with a basket!', '¡Tonto del bote!', 'Beneit amb accessori'], 2, 'r', 'elder', '', 'Pourquoi un cabas ? Personne ne sait plus. Il est resté.'],
  ['moniato', 'Moniato!', ['Patate douce !', 'You sweet potato!', '¡Boniato!', 'Tubercle amb casc'], 2, 'c', 'local waiter party', '', 'Se mange grillé à la Toussaint, avec des châtaignes. Se prend dans les dents toute l’année.'],
  ['totil', 'Tòtil!', ['Gros crapaud !', 'You toad!', '¡Zoquete!', 'Gripau, i ruc'], 2, 'r', 'elder local'],
  ['trinxeraire', 'Trinxeraire!', ['Traîne-savates !', 'Street urchin!', '¡Golfo!', 'Brivall de carrer'], 3, 'e', 'elder', '', 'Les gamins des rues de la Barcelone de 1900. Toi, tu as juste la batterie en plus.'],
  ['tastaolletes', 'Tastaolletes!', ['Goûteur de marmites !', 'Pot-sampler!', '¡Culo de mal asiento!', 'Ho tasta tot i no acaba res'], 1, 'e', 'waiter elder', 'terrace', 'Celui qui commence tout et ne finit rien. Tu as goûté à ma table, à ma chaise et à mon café.'],
  ['potiner', 'Potiner!', ['Bousilleur !', 'You botcher!', '¡Chapuzas!', 'Fa les coses de qualsevol manera'], 2, 'r', 'worker elder'],
  ['estaquirot', 'Estaquirot!', ['Épouvantail !', 'You scarecrow!', '¡Pasmarote!', 'Plantat i sense fer res'], 1, 'r', 'elder local', 'fall'],
  ['xitxarello', 'Xitxarel·lo!', ['Blanc-bec !', 'You whippersnapper!', '¡Niñato!', 'Jovenet pretensiós'], 2, 'e', 'elder business', '', 'Avec un vrai l géminé (l·l), le point volant qui n’existe qu’en catalan. Collector.'],
  ['setciencies', 'Setciències!', ['Monsieur Je-sais-tout !', 'Clever clogs!', '¡Sabelotodo!', 'Ho sap tot, menys frenar'], 1, 'r', 'local business', 'repeat', 'Mot à mot « sept sciences ». Le code de la route n’en fait pas partie.'],
  ['escanyapobres', 'Escanyapobres!', ['Étrangleur de pauvres !', 'Pauper-strangler!', '¡Usurero!', 'Com alguns propietaris'], 3, 'l', 'elder worker', '', 'L’usurier, titre d’un roman de Narcís Oller (1884). Aujourd’hui, il loue des studios à 1 200 euros.'],
  ['pomes_agres', 'Cara de pomes agres!', ['Tête de pommes aigres !', 'Sour-apple face!', '¡Cara de vinagre!', 'Cara de pocs amics'], 1, 'r', 'local waiter', 'fall'],
  ['pastar_fang', 'Ves a pastar fang!', ['Va pétrir de la boue !', 'Go and knead mud!', '¡Vete a freír espárragos!', 'I que t’hi estiguis una bona estona'], 3, 'r', 'elder local worker', '', 'La façon catalane d’envoyer quelqu’un très loin, avec une activité manuelle.'],
  ['escampar_boira', 'Ves a escampar la boira!', ['Va éparpiller le brouillard !', 'Go and scatter the fog!', '¡Vete a tomar viento!', 'Au, a passejar'], 2, 'e', 'elder local waiter', 'near', 'La plus jolie manière au monde de dire « dégage ».'],
  ['fot_el_camp', 'Fot el camp d’aquí!', ['Fous le camp d’ici !', 'Get the hell out of here!', '¡Lárgate de aquí!', 'Marxa, i de pressa'], 5, 'c', 'local waiter worker party', 'terrace repeat'],
  ['dos_dits', 'No tens dos dits de front!', ['T’as pas deux sous de jugeote !', 'Not two brain cells to rub together!', '¡No tienes dos dedos de frente!', 'Poc seny'], 3, 'r', 'elder business'],
  ['falta_un_bull', 'Et falta un bull!', ['Il te manque une cuisson !', 'You’re half-baked!', '¡Te falta un hervor!', 'Encara ets cru'], 2, 'r', 'waiter local elder', '', 'Pas assez cuit. Remets-toi à feu doux et reviens dans vingt minutes.'],
  ['enteniment', 'T’has begut l’enteniment!', ['T’as perdu la boule !', 'You’ve drunk your brains away!', '¡Has perdido el juicio!', 'I sense gel'], 3, 'e', 'elder local', 'scooter', 'Mot à mot « tu as bu ton entendement ». D’un trait, visiblement.'],
  ['bolet', 'Estàs tocat del bolet!', ['T’es fêlé du champignon !', 'You’re touched in the mushroom!', '¡Estás tocado del ala!', 'El bolet és el cap'], 3, 'r', 'local party elder', '', 'Le champignon, c’est le crâne. En Catalogne, tout finit par une histoire de champignons.'],
  ['cara_esquena', 'Tens més cara que esquena!', ['T’as un culot monstre !', 'More cheek than back!', '¡Tienes más cara que espalda!', 'I mira que l’esquena és ampla'], 2, 'r', 'local waiter business', 'sidewalk repeat'],
  ['enze', 'Mira per on vas, tros d’enze!', ['Regarde où tu vas, espèce d’appeau !', 'Watch where you’re going, you decoy!', '¡Mira por dónde vas, pedazo de bobo!', 'Un enze és un ocell d’esquer'], 3, 'c', 'local elder worker business', '', 'L’enze est l’oiseau attaché qui attire les autres dans le piège. Un métier, mais pas une vocation.'],
  ['vorera', 'Això és una vorera, no un circuit!', ['C’est un trottoir, pas un circuit !', 'This is a pavement, not a racetrack!', '¡Esto es una acera, no un circuito!', 'Les voreres són per caminar'], 3, 'c', 'local elder business', 'sidewalk'],
  ['carril', 'El carril bici és allà, capsigrany!', ['La piste cyclable est là-bas, tête de pois chiche !', 'The bike lane is over there, chickpea-head!', '¡El carril bici está allí, cabeza de garbanzo!', 'Allà, on hi ha la bici pintada'], 2, 'c', 'local sport elder', 'sidewalk bike'],
  ['lloguer', 'Pago mil dos-cents euros de lloguer i encara m’atropellen!', ['Je paie 1 200 euros de loyer et en plus on me roule dessus !', 'I pay 1,200 euros in rent and I still get run over!', '¡Pago mil doscientos euros de alquiler y encima me atropellan!', 'I sense ascensor'], 5, 'e', 'local worker business', '', 'Et c’est un 40 m² sans ascenseur, sur cour.'],
  ['tramvia', 'Al meu temps anàvem amb tramvia i no passava res!', ['De mon temps on prenait le tramway et tout allait bien !', 'In my day we took the tram and nobody got hurt!', '¡En mis tiempos íbamos en tranvía y no pasaba nada!', 'Nostàlgia sobre rails'], 2, 'e', 'elder', '', 'Petit rappel : c’est un tramway qui a renversé Gaudí, en 1926.'],
  ['patinet', 'Ja te’n donaré jo, de patinet!', ['Je vais t’en donner, moi, de la trottinette !', 'I’ll give you scooter!', '¡Ya te daré yo a ti patinete!', 'Amenaça amb bastó'], 3, 'r', 'elder', 'scooter'],
  ['mare', 'Ja en parlaré jo, amb la teva mare!', ['Je vais en toucher deux mots à ta mère !', 'I’ll be having a word with your mother!', '¡Ya hablaré yo con tu madre!', 'L’amenaça definitiva'], 2, 'e', 'elder', 'repeat', 'L’arme nucléaire. Elle a sûrement déjà son numéro.'],
  ['castell', 'Caus més de pressa que un castell sense pinya!', ['Tu tombes plus vite qu’une tour humaine sans socle !', 'You fall faster than a human tower with no base!', '¡Te caes más rápido que una torre humana sin base!', 'Fer llenya, en diuen'], 3, 'l', 'local elder', 'fall', 'Les castells sont les tours humaines ; la pinya, la foule qui amortit. Toi, tu n’avais pas de pinya.'],
  ['bon_vent', 'Bon vent i barca nova!', ['Bon vent, et barque neuve !', 'Fair winds and a new boat!', '¡Vete con viento fresco!', 'I no cal que tornis'], 1, 'l', 'elder local', 'repeat', 'Adieu de marins : tellement poli qu’on met deux secondes à comprendre qu’on se fait jeter.'],
  ['carallot', 'Carallot!', ['Grand dadais !', 'You big lummox!', '¡Pasmarote!', 'Beneitot'], 3, 'r', 'local worker elder'],
  ['figaflor', 'Figaflor!', ['Espèce de mollasson !', 'You big softie!', '¡Blandengue!', 'Persona fluixa i delicada'], 2, 'r', 'local elder'],
  ['carbassa', 'Cap de carbassa!', ['Tête de citrouille !', 'Pumpkin-head!', '¡Cabeza de calabaza!', 'Gros per fora, buit per dins'], 2, 'c', 'local elder waiter'],
  ['ximplet', 'Ximplet!', ['Gros nigaud !', 'You silly thing!', '¡Bobalicón!', 'Beneitó'], 1, 'c', 'elder local'],
  ['poca_traca', 'Poca-traça!', ['Quel empoté !', 'Butterfingers!', '¡Manazas!', 'Maldestre'], 2, 'c', 'elder local worker', 'bike'],
  ['soca', 'Tros de soca!', ['Espèce de souche !', 'You tree stump!', '¡Pedazo de tronco!', 'Dur d’enteniment'], 3, 'c', 'local worker elder'],
  ['barra', 'Quina barra que tens!', ['Quel culot !', 'What a nerve!', '¡Qué morro tienes!', 'Quina cara més dura'], 3, 'c', 'local business waiter elder', 'sidewalk repeat'],
  ['sac', 'Ves a prendre pel sac!', ['Va te faire voir !', 'Sod right off!', '¡Vete a tomar por saco!', 'Fora d’aquí, i ben lluny'], 5, 'c', 'local worker party'],
  ['sogra', 'Que et persegueix la sogra?', ['T’as ta belle-mère aux trousses ?', 'Is your mother-in-law after you?', '¿Te persigue la suegra o qué?', 'Quina pressa que portes'], 4, 'r', 'local waiter elder', 'repeat'],
  ['tour', 'Què et penses, que corres el Tour de França?', ['Tu te crois au Tour de France ?', 'Think you’re in the Tour de France?', '¿Te crees que corres el Tour de Francia?', 'I sense mallot groc'], 4, 'r', 'local elder sport', 'bike'],
  ['conill', 'Ets més curt que la cua d’un conill!', ['T’as l’esprit plus court qu’une queue de lapin !', 'You’re shorter on brains than a rabbit is on tail!', '¡Eres más corto que el rabo de un conejo!', 'Curt de gambals'], 3, 'r', 'local elder worker'],
  ['autoescola', 'Torna a l’autoescola!', ['Retourne à l’auto-école !', 'Get back to driving school!', '¡Vuelve a la autoescuela!', 'A aprendre’n'], 3, 'c', 'local business worker'],
  ['regalen', 'Frena, que no regalen res!', ['Freine, y a rien de gratuit au bout !', 'Slow down, they’re not giving anything away!', '¡Frena, que no regalan nada!', 'Sense presses'], 4, 'c', 'local waiter worker', 'near'],
  ['tallat', 'M’has tirat el tallat, animal!', ['T’as renversé mon café, animal !', 'You spilt my coffee, you animal!', '¡Me has tirado el cortado, animal!', 'Ni cafè ni llet'], 3, 'r', 'local business waiter', 'terrace'],
  ['coloms', 'Fins i tot els coloms tenen més educació!', ['Même les pigeons sont mieux élevés !', 'Even the pigeons have better manners!', '¡Hasta las palomas tienen más educación!', 'I mira que els coloms'], 2, 'r', 'elder local', 'sidewalk'],
])

// ---------------------------------------------------------------------------------------------------------------- Spanish
const ES = rows('es', [
  ['gilipollas', '¡Gilipollas!', ['Connard !', 'Dickhead!', 'Clásico nacional', 'Carallot!'], 4, 'c', 'local worker waiter party business', '', 'Le grand classique. Se dit avec un i très long quand l’impact était latéral.'],
  ['capullo', '¡Capullo!', ['Bourgeon !', 'You prick!', 'Flor sin abrir', 'Poncella'], 3, 'c', 'local worker party waiter', '', 'Officiellement, un bouton de fleur. Officiellement.'],
  ['soplagaitas', '¡Soplagaitas!', ['Souffleur de cornemuse !', 'Bagpipe-blower!', 'Tonto con instrumento', 'Bufagaites!'], 4, 'r', 'local elder worker', '', 'Aucun joueur de cornemuse n’a été maltraité.'],
  ['mamarracho', '¡Mamarracho!', ['Guignol !', 'You clown!', 'Espantajo ridículo', 'Ninot ridícul'], 2, 'c', 'elder business local'],
  ['tontolaba', '¡Tontolaba!', ['Couillon de la fève !', 'You bean-cake fool!', 'El tonto al que le toca el haba', 'Beneit de la fava'], 2, 'c', 'party worker local', '', 'Le « tonto del haba » est celui qui trouve la fève dans la galette des rois, et qui paie.'],
  ['cantamananas', '¡Cantamañanas!', ['Beau parleur !', 'All talk, no brakes!', 'Promete mucho y no cumple', 'Xerraire'], 2, 'r', 'business elder local', '', 'Mot à mot « chante-matins ». Il promet qu’il va freiner.'],
  ['bellota', '¡Animal de bellota!', ['Bête à glands !', 'You acorn-fed beast!', 'Como el jamón, pero sin gracia', 'Porc de gla!'], 3, 'c', 'local worker elder waiter', '', 'Un cochon nourri aux glands. En jambon, c’est un compliment à 90 euros le kilo.'],
  ['patinete', '¡Me cago en tu patinete!', ['Je chie sur ta trottinette !', 'I crap on your scooter!', 'Y en el cargador', 'Em cago en el teu patinet!'], 5, 'c', 'local worker waiter party', 'scooter'],
  ['leche', '¡Me cago en la leche!', ['Bordel de lait !', 'I crap in the milk!', 'Lácteo y contundente', 'Em cago en la llet!'], 4, 'c', 'local worker waiter'],
  ['mar_salada', '¡Me cago en la mar salada!', ['Bordel de mer salée !', 'I crap in the salty sea!', 'Con vistas a la playa', 'Em cago en la mar salada!'], 4, 'r', 'elder worker', '', 'Version littorale. La Barceloneta est à deux pas, fais pas ça.'],
  ['mecachis', '¡Mecachis en la mar!', ['Saperlipopette !', 'Blast and seaweed!', 'Para todos los públicos', 'Vatua l’olla!'], 1, 'r', 'elder', 'near', 'La version tout public de la précédente. Certifiée par toutes les grands-mères.'],
  ['merluzo', '¡Merluzo!', ['Espèce de merlu !', 'You great hake!', 'Pescado con patas', 'Lluç amb potes'], 2, 'c', 'local waiter elder', '', 'Poisson à l’œil vide. Excellent en sauce verte.'],
  ['cenutrio', '¡Cenutrio!', ['Gros balourd !', 'You oaf!', 'Lento y torpe', 'Lent i maldestre'], 2, 'c', 'local worker'],
  ['zoquete', '¡Zoquete!', ['Bûche !', 'You block of wood!', 'Taco de madera', 'Tros de soca!'], 2, 'c', 'elder business'],
  ['percebe', '¡Percebe!', ['Pouce-pied !', 'You barnacle!', 'Marisco de roca', 'Peu de cabra'], 2, 'r', 'waiter local', '', 'Un crustacé accroché à son rocher, sans cervelle, hors de prix. Tu n’es que les deux premiers.'],
  ['berzotas', '¡Berzotas!', ['Espèce de chou-fleur !', 'Cabbage-brain!', 'De berza, col', 'Tros de bròquil!'], 2, 'c', 'worker local'],
  ['mequetrefe', '¡Mequetrefe!', ['Freluquet !', 'You pipsqueak!', 'Entrometido e inútil', 'Tafaner i inútil'], 1, 'r', 'elder business', '', 'À prononcer d’un seul souffle, le menton levé.'],
  ['papanatas', '¡Papanatas!', ['Gobe-mouches !', 'Cream-gobbler!', 'Come nata y no se entera', 'Badoc!'], 1, 'r', 'elder business', '', 'Mot à mot « avale-crème ». Tant de pâtisseries pour en arriver là.'],
  ['chorlito', '¡Cabeza de chorlito!', ['Tête de linotte !', 'Plover-brain!', 'Pajarito despistado', 'Cap de pardals'], 1, 'c', 'elder local business'],
  ['caradura', '¡Caradura!', ['Gonflé, celui-là !', 'What a nerve!', 'Rostro de cemento', 'Barrut'], 2, 'c', 'business waiter local', 'sidewalk repeat'],
  ['mendrugo', '¡Mendrugo!', ['Vieux quignon !', 'You stale crust!', 'Pan duro', 'Rosegó de pa sec'], 2, 'c', 'waiter worker local', '', 'Du pain dur. À Barcelone, on le frotterait à la tomate et ce serait réglé.'],
  ['melon', '¡Melón!', ['Melon !', 'You melon!', 'Fruta de temporada', 'Cap de meló!'], 1, 'c', 'local waiter party'],
  ['cernicalo', '¡Cernícalo!', ['Buse !', 'You great booby!', 'Rapaz poco espabilada', 'Xoriguer'], 2, 'e', 'elder business', '', 'Un faucon crécerelle. L’espagnol insulte beaucoup en ornithologie.'],
  ['tuercebotas', '¡Tuercebotas!', ['Pied carré !', 'You boot-twister!', 'Futbolista malo', 'Futbolista dolent'], 2, 'e', 'sport party', '', 'Se dit du footballeur qui tire en touche devant le but vide.'],
  ['chupoptero', '¡Chupóptero!', ['Espèce de parasite !', 'You salaried leech!', 'Cobra y no trabaja', 'Cobra i no treballa'], 2, 'e', 'worker elder', '', 'Insecte imaginaire de la famille des fonctionnaires fantômes.'],
  ['robaperas', '¡Robaperas!', ['Voleur de poires !', 'Pear thief!', 'Ladrón de poca monta', 'Lladregot'], 2, 'r', 'local elder', '', 'Un délinquant, mais au rayon fruits.'],
  ['abrazafarolas', '¡Abrazafarolas!', ['Embrasseur de réverbères !', 'Lamp-post hugger!', 'Borracho cariñoso', 'Abraçafanals!'], 2, 'l', 'party local', 'fall', 'Popularisé à la radio par un journaliste sportif des années 80. Les réverbères de Gaudí méritent bien un câlin.'],
  ['esparragos', '¡Vete a freír espárragos!', ['Va te faire cuire un œuf !', 'Go and fry some asparagus!', 'Se hacen rápido, pero no vuelvas', 'Ves a fregir espàrrecs'], 2, 'c', 'elder waiter local', '', 'En français on cuit un œuf, en espagnol on frit des asperges. Même politesse.'],
  ['porra', '¡Vete a la porra!', ['Va au diable !', 'Go to blazes!', 'La del churrero, no', 'Ves a fer punyetes'], 2, 'c', 'elder local business'],
  ['morcilla', '¡Que te den morcilla!', ['Qu’on te donne du boudin !', 'May they feed you black pudding!', 'Y sin arroz', 'Que et bombin!'], 3, 'r', 'waiter elder worker', 'terrace', 'Longtemps une vraie menace, aujourd’hui une tapa à 6,50 euros.'],
  ['saco', '¡Anda y que te den!', ['Va te faire voir !', 'Get stuffed!', 'Con cariño', 'Au, que et donin!'], 4, 'c', 'local worker party waiter'],
  ['pires', '¡Que te pires, vampiro!', ['Tire-toi, vampire !', 'Retire, vampire!', 'Rima de barrio', 'Ja pots fugir, vampir!'], 2, 'e', 'party local', 'repeat', 'Ça rime, donc c’est vrai.'],
  ['contrabando', '¡Tienes menos luces que un barco de contrabando!', ['T’as moins de lumières qu’un bateau de contrebande !', 'You’re dimmer than a smuggler’s boat!', 'Ni faros ni entendederas', 'Tens menys llums que un vaixell de contraban!'], 4, 'l', 'elder worker local', '', '« Luces », ce sont les phares et l’intelligence. Tu n’as allumé ni les uns ni l’autre.'],
  ['abundio', '¡Eres más tonto que Abundio!', ['T’es plus bête qu’Abundio !', 'You’re thicker than Abundio!', 'Tonto de referencia', 'Ets més ruc que l’Abundio!'], 3, 'e', 'elder worker local', '', 'Légende espagnole : Abundio a vendu sa voiture pour pouvoir acheter de l’essence.'],
  ['tombola', '¿Dónde te dieron el carné, en una tómbola?', ['Ton permis, tu l’as gagné à la tombola ?', 'Did you win your licence in a raffle?', 'Papeletas a un euro', 'On et van donar el carnet, en una tómbola?'], 3, 'c', 'business worker elder', '', 'Pour une trottinette il n’en faut pas. C’est bien le problème.'],
  ['cantaro', '¡La acera es para las personas, alma de cántaro!', ['Le trottoir, c’est pour les gens, âme de cruche !', 'Pavements are for people, you soul of a jug!', 'Con cariño de abuela', 'La vorera és per a les persones, ànima de càntir!'], 2, 'r', 'elder', 'sidewalk', '« Âme de cruche » : très tendre, très vexant.'],
  ['trastero', '¡Mil euros por un trastero sin ventana y encima esto!', ['Mille euros pour un cagibi sans fenêtre, et en plus ça !', 'A thousand euros for a windowless cupboard, and now this!', 'Cabe la cama o cabes tú', 'Mil euros per un traster sense finestra i a sobre això!'], 5, 'e', 'worker local party', '', 'L’annonce disait « charmant studio cosy ».'],
  ['ruedas', '¡Así se te pinchen las dos ruedas!', ['Que tes deux pneus crèvent !', 'May both your tyres go flat!', 'Maldición de barrio', 'Així se’t punxin les dues rodes!'], 3, 'r', 'local elder worker sport', 'bike scooter'],
  ['semaforo', '¡Ojalá te toquen todos los semáforos en rojo!', ['Puisses-tu avoir tous les feux au rouge !', 'May every light turn red for you!', 'Del Llobregat al Besòs', 'Així trobis tots els semàfors en vermell!'], 2, 'l', 'business elder local', 'repeat', 'Sur Aragó, avec l’onde verte, il faut être maudit pour ça. Voilà qui est fait.'],
  ['cadera', '¡Cuidado, que la cadera es nueva!', ['Attention, ma hanche est neuve !', 'Careful, that hip is brand new!', 'Titanio con garantía', 'Compte, que el maluc és nou!'], 3, 'r', 'elder', '', 'Garantie deux ans, chocs de trottinette exclus.'],
  ['san_fermin', '¡Ni en San Fermín corren tanto!', ['Même à la San Fermín ils courent moins vite !', 'Even the bulls in Pamplona are slower!', 'Y allí avisan con un cohete', 'Ni als sanfermins corren tant!'], 5, 'r', 'local elder waiter'],
  ['alcornoque', '¡Pedazo de alcornoque!', ['Espèce de chêne-liège !', 'You lump of cork oak!', 'Árbol noble, tú no tanto', 'Tros de surera'], 3, 'c', 'elder worker local'],
  ['regadera', '¡Estás como una regadera!', ['T’es fêlé comme un arrosoir !', 'You’re as mad as a watering can!', 'Llena de agujeros', 'Estàs com un llum!'], 2, 'c', 'local elder business', 'near'],
  ['hervor', '¡A ti te falta un hervor!', ['Toi, t’es pas fini de cuire !', 'You’re not fully cooked!', 'Diez minutos más', 'A tu et falta un bull!'], 2, 'r', 'waiter elder'],
  ['calcetin', '¡Ojalá pises un charco en calcetines!', ['Puisses-tu marcher dans une flaque en chaussettes !', 'May you step in a puddle in your socks!', 'La maldición perfecta', 'Així trepitgis un bassal amb mitjons!'], 2, 'l', 'party elder local', 'repeat', 'Aucune violence, aucun recours, aucune défense possible. La perfection.'],
  ['zopenco', '¡Zopenco!', ['Gros lourdaud !', 'You great oaf!', '¡Torpe y tonto a la vez!', 'Talòs!'], 2, 'c', 'elder local worker'],
  ['tarugo', '¡Tarugo!', ['Bûche !', 'You blockhead!', '¡Más duro que la madera!', 'Tros de soca!'], 2, 'c', 'local worker waiter'],
  ['cebollino', '¡Cebollino!', ['Tête de ciboulette !', 'You spring onion!', '¡Tonto con olor a cebolla!', 'Ceballot!'], 2, 'c', 'local waiter elder'],
  ['botarate', '¡Botarate!', ['Espèce d’écervelé !', 'You reckless fool!', '¡Alocado y sin juicio!', 'Eixelebrat!'], 3, 'r', 'elder business'],
  ['gaznapiro', '¡Gaznápiro!', ['Grand benêt !', 'You gormless lump!', '¡Palurdo que se emboba con todo!', 'Babau!'], 3, 'e', 'elder'],
  ['pelagatos', '¡Pelagatos!', ['Moins que rien !', 'You nobody!', '¡Un don nadie!', 'Pelacanyes!'], 2, 'c', 'elder business local'],
  ['punetas', '¡Vete a hacer puñetas!', ['Va te faire cuire un œuf !', 'Go and take a running jump!', '¡Vete bien lejos!', 'Ves a fer punyetes!'], 4, 'c', 'elder local worker'],
  ['compre', '¡Que te compre quien te entienda!', ['Bon courage à celui qui te comprend !', 'Good luck to whoever understands you!', '¡No hay quien te entienda!', 'Que et compri qui t’entengui!'], 3, 'r', 'elder local waiter'],
  ['chaleco', '¡Eres más corto que las mangas de un chaleco!', ['T’as les idées plus courtes que les manches d’un gilet !', 'You’ve got as much upstairs as a waistcoat has sleeves!', '¡Muy corto, vamos!', 'Ets més curt que les mànigues d’una armilla!'], 3, 'r', 'local elder worker waiter'],
  ['mono', '¡Tienes más peligro que un mono con dos pistolas!', ['T’es plus dangereux qu’un singe avec deux pistolets !', 'You’re more dangerous than a monkey with two pistols!', '¡Un peligro público!', 'Tens més perill que una mona amb dues pistoles!'], 5, 'e', 'local waiter worker'],
  ['morro', '¡Menudo morro tienes!', ['T’as un sacré culot !', 'You’ve got some cheek!', '¡Qué cara más dura!', 'Quin morro que tens!'], 3, 'c', 'local waiter business', 'sidewalk repeat'],
  ['tornillo', '¡Te sobran dos ruedas y te falta un tornillo!', ['T’as deux roues en trop et une case en moins !', 'Two wheels too many and a screw loose!', '¡Estás fatal de lo tuyo!', 'Et sobren dues rodes i et falta un cargol!'], 4, 'e', 'local worker elder', 'bike scooter'],
  ['videojuego', '¡Que esto no es un videojuego!', ['C’est pas un jeu vidéo, ici !', 'This isn’t a video game!', '¿O sí?', 'Que això no és un videojoc!'], 4, 'l', 'local elder business'],
  ['muelas', '¡Me cago en tus muelas!', ['Je chie sur tes molaires !', 'I crap on your molars!', '¡Y en las del juicio también!', 'Em cago en els teus queixals!'], 5, 'c', 'local worker waiter'],
  ['mercadillo', '¡Frena, campeón de mercadillo!', ['Freine, champion de pacotille !', 'Brake, you car-boot champion!', '¡Campeón de nada!', 'Frena, campió de mercadet!'], 3, 'r', 'local worker sport', 'bike'],
  ['gafas', '¡Mis gafas! ¡Que eran progresivas!', ['Mes lunettes ! C’étaient des progressifs !', 'My glasses! They were varifocals!', '¡Y carísimas!', 'Les meves ulleres! Que eren progressives!'], 3, 'r', 'elder'],
  ['compra', '¡Los huevos! ¡Que llevaba los huevos en la bolsa!', ['Les œufs ! J’avais les œufs dans le sac !', 'My eggs! I had eggs in that bag!', '¡Tortilla para todos!', 'Els ous! Que portava els ous a la bossa!'], 4, 'r', 'elder local'],
])

// ---------------------------------------------------------------------------------------------------------------- Visitors
const FR = rows('fr', [
  ['bourricot', 'Espèce de bourricot !', ['Un petit âne, avec des roues', 'You little donkey!', '¡Serás borrico!', 'Tros de ruquet!'], 4, 'c', 'tourist', '', 'Un petit âne. Il freine mieux que toi.'],
  ['andouille', 'Andouille !', ['De Vire ou de Guémené, au choix', 'You silly sausage!', '¡Salchicha!', 'Botifarra!'], 2, 'c', 'tourist', '', 'La seule charcuterie dont on puisse traiter quelqu’un sans vraiment le vexer.'],
  ['abruti', 'Mais quel abruti !', ['Constat à l’amiable', 'What a nitwit!', '¡Menudo idiota!', 'Quin idiota!'], 3, 'c', 'tourist business'],
  ['patate', 'Va donc, eh, patate !', ['Avec l’accent de Paname', 'Get lost, potato!', '¡Anda ya, patata!', 'Au va, patata!'], 2, 'r', 'tourist', 'near'],
  ['connard', 'Connard !', ['Le mot juste', 'Arsehole!', '¡Gilipollas!', 'Malparit!'], 5, 'c', 'tourist party', '', 'Six heures et demie de TGV pour s’entendre parler français.'],
  ['ca_va_pas', 'Non mais ça va pas, la tête ?', ['Question rhétorique', 'Are you right in the head?', '¿Pero tú estás bien de la cabeza?', 'Però que estàs bé del cap?'], 3, 'c', 'tourist business'],
  ['roulettes', 'Bougre d’andouille à roulettes !', ['L’andouille, version mobile', 'You blasted sausage on wheels!', '¡Pedazo de salchicha con ruedas!', 'Tros de botifarra amb rodes!'], 3, 'e', 'tourist', 'scooter', 'Pour une fois, les roulettes ne sont pas une image.'],
  ['pochette', 'T’as eu ton permis dans une pochette-surprise ?', ['Le classique des classiques', 'Did your licence come out of a Christmas cracker?', '¿Te tocó el carné en los cereales?', 'T’ha tocat el carnet als cereals?'], 3, 'c', 'tourist business'],
  ['oeuf', 'Va te faire cuire un œuf !', ['Trois minutes, à la coque', 'Go and boil your head!', '¡Vete a freír espárragos!', 'Ves a pastar fang!'], 4, 'r', 'tourist'],
  ['mollusque', 'Espèce de mollusque motorisé !', ['Un bulot, mais avec une batterie', 'You motorised mollusc!', '¡Molusco motorizado!', 'Mol·lusc motoritzat!'], 3, 'e', 'tourist', 'scooter'],
  ['paris', 'Même à Paris on fait pas ça ! Enfin si, mais quand même !', ['L’honnêteté fait mal', 'Not even in Paris! Well, yes, but still!', '¡Ni en París hacen esto! Bueno, sí, ¡pero aun así!', 'Ni a París! Bé, sí, però vaja!'], 3, 'l', 'tourist', '', 'La mauvaise foi, puis la lucidité, en moins de trois secondes.'],
  ['etoile', 'Une étoile ! Je mets une seule étoile !', ['La vengeance du vacancier', 'One star! I’m giving this one star!', '¡Una estrella! ¡Le pongo una estrella!', 'Una estrella! Hi poso una estrella!'], 2, 'e', 'tourist', 'repeat terrace', '« Ville charmante mais les trottinettes sont trop dures. »'],
  ['gaufres', 'Moule à gaufres !', ['Emprunté à un capitaine barbu', 'Waffle iron!', '¡Molde de gofres!', 'Motlle de gofres!'], 2, 'l', 'tourist', 'fall', 'Vu l’état du sol après ta chute, le gaufrage est réussi.'],
  ['cornichon', 'Espèce de cornichon !', ['Espèce de cornichon !', 'You gherkin!', '¡Pedazo de pepinillo!', 'Tros de cogombret!'], 2, 'c', 'tourist'],
  ['buse', 'Triple buse !', ['Triple idiot !', 'You triple buzzard!', '¡Triple merluzo!', 'Triple gamarús!'], 3, 'r', 'tourist'],
  ['banane', 'Eh, banane !', ['Eh, idiot !', 'Oi, banana!', '¡Eh, plátano!', 'Ei, plàtan!'], 2, 'c', 'tourist party'],
  ['dimanche', 'Chauffard du dimanche !', ['Conducteur du dimanche !', 'Sunday driver!', '¡Dominguero!', 'Dominguer!'], 3, 'c', 'tourist business'],
  ['frein', 'Et le frein, c’est pour décorer ?', ['Freine, enfin !', 'Are those brakes just for show?', '¿Y el freno, es de adorno?', 'I el fre, és de decoració?'], 3, 'c', 'tourist business'],
  ['baguette', 'Ma baguette ! T’as roulé sur ma baguette !', ['Un drame national !', 'My baguette! You rode over my baguette!', '¡Mi baguette! ¡Me la has atropellado!', 'La meva baguet! Me l’has atropellada!'], 4, 'e', 'tourist'],
  ['petites_roues', 'Remets tes petites roues !', ['Retourne apprendre !', 'Put your stabilisers back on!', '¡Ponte otra vez los ruedines!', 'Torna a posar-te les rodetes!'], 3, 'r', 'tourist sport', 'bike'],
  ['pignouf', 'Quel pignouf !', ['Quel malotru !', 'What a lout!', '¡Menudo patán!', 'Quin pocavergonya!'], 2, 'r', 'tourist business'],
  ['cretin', 'Crétin des Alpes !', ['Idiot de montagne !', 'You Alpine cretin!', '¡Cretino de los Alpes!', 'Cretí dels Alps!'], 4, 'r', 'tourist'],
])
const EN = rows('en', [
  ['muppet', 'You absolute muppet!', ['Espèce de guignol !', 'British for beginners', '¡Pedazo de payaso!', 'Tros de ninot!'], 2, 'c', 'tourist party', '', 'L’insulte anglaise de base : ça sonne gentil, ça ne l’est pas.'],
  ['wanker', 'Oi! Wanker!', ['Hé ! Branleur !', 'As heard at every roundabout', '¡Eh! ¡Capullo!', 'Ei! Carallot!'], 4, 'c', 'tourist party'],
  ['plonker', 'You utter plonker!', ['Quel empoté !', 'South London vintage', '¡Menudo pánfilo!', 'Quin talòs!'], 2, 'r', 'tourist'],
  ['bloody_hell', 'Bloody hell, mate!', ['Bon sang, mon pote !', 'Shock, politely', '¡Madre mía, colega!', 'Ostres, tio!'], 5, 'c', 'tourist party sport', 'near'],
  ['numpty', 'Watch it, you numpty!', ['Fais gaffe, gros nigaud !', 'Scottish seal of approval', '¡Cuidado, merluzo!', 'Compte, babau!'], 2, 'r', 'tourist', '', 'Vient d’Écosse. Élu un jour mot préféré des Écossais, ça les résume bien.'],
  ['sangria', 'You spilled my sangria, you donkey!', ['T’as renversé ma sangria, bourricot !', 'Fourteen euros a jug', '¡Me has tirado la sangría, burro!', 'M’has vessat la sangria, ruc!'], 3, 'r', 'tourist party', 'terrace', '14 euros le pichet, dont 13 de glaçons.'],
  ['pavement', 'It’s called a pavement, not a racetrack!', ['Ça s’appelle un trottoir, pas une piste !', 'With a wagging finger', '¡Se llama acera, no circuito!', 'Se’n diu vorera, no circuit!'], 2, 'c', 'tourist business', 'sidewalk'],
  ['manager', 'I need to speak to the manager of this city!', ['Je veux parler au responsable de cette ville !', 'He is on holiday until September', '¡Quiero hablar con el encargado de esta ciudad!', 'Vull parlar amb l’encarregat d’aquesta ciutat!'], 2, 'e', 'tourist', 'repeat', 'Il est en congés jusqu’en septembre, comme tout le monde.'],
  ['haporth', 'You daft ha’p’orth!', ['Grand bêta à deux sous !', 'Half a penny’s worth of daftness', '¡Tontorrón de medio penique!', 'Beneit de mig penic!'], 1, 'l', 'tourist', '', '« Halfpennyworth » : tu vaux un demi-penny de bêtise. Tendresse du nord de l’Angleterre.'],
  ['tour', 'Nobody said the walking tour was full contact!', ['Personne n’avait dit que la visite guidée était un sport de combat !', 'Tips not included', '¡Nadie dijo que la visita guiada fuera un deporte de contacto!', 'Ningú no va dir que la visita guiada fos esport de contacte!'], 5, 'e', 'tourist'],
  ['jackass', 'Hey! Jackass!', ['Hé ! Bourrique !', 'With a baseball cap', '¡Eh! ¡Imbécil!', 'Ei! Ruc!'], 4, 'c', 'tourist sport'],
  ['pillock', 'You total pillock!', ['Quel abruti fini !', 'A complete idiot!', '¡Eres un completo idiota!', 'Ets un ase complet!'], 3, 'c', 'tourist party'],
  ['spanner', 'Oi, you spanner!', ['Hé, espèce de clé à molette !', 'Hey, you tool!', '¡Eh, pedazo de llave inglesa!', 'Ei, tros de clau anglesa!'], 2, 'c', 'tourist party'],
  ['walnut', 'Use your brakes, you walnut!', ['Freine, espèce de noix !', 'Slow down, you nut!', '¡Frena, pedazo de nuez!', 'Frena, tros de nou!'], 3, 'c', 'tourist sport'],
  ['doughnut', 'Absolute doughnut!', ['Quel beignet !', 'A perfect fool!', '¡Menudo dónut!', 'Quin bunyol!'], 2, 'c', 'tourist party'],
  ['ice_cream', 'My ice cream! You monster!', ['Ma glace ! Espèce de monstre !', 'Two scoops, gone!', '¡Mi helado! ¡Monstruo!', 'El meu gelat! Monstre!'], 3, 'r', 'tourist'],
  ['yesterday', 'Did you learn to ride yesterday?', ['T’as appris à rouler hier ?', 'A beginner, clearly!', '¿Aprendiste a montar ayer?', 'En vas aprendre ahir?'], 3, 'c', 'tourist sport', 'bike'],
  ['holiday', 'I’m on holiday, you lunatic!', ['Je suis en vacances, espèce de malade !', 'I came here to relax!', '¡Estoy de vacaciones, pirado!', 'Estic de vacances, sonat!'], 4, 'c', 'tourist'],
  ['review', 'That’s going in my review!', ['Ça, je le mets dans mon avis !', 'One star, at best!', '¡Esto lo pongo en mi reseña!', 'Això ho poso a la ressenya!'], 2, 'r', 'tourist', 'repeat'],
  ['wombat', 'You clumsy wombat!', ['Espèce de wombat maladroit !', 'A large furry fool!', '¡Uómbat patoso!', 'Uombat maldestre!'], 3, 'e', 'tourist'],
])
const DE = rows('de', [
  ['vollpfosten', 'Du Vollpfosten!', ['Espèce de poteau massif !', 'You plank!', '¡Poste macizo!', 'Tros de pal massís!'], 5, 'c', 'tourist party', '', 'Plus dense qu’un poteau creux. L’allemand est une langue précise.'],
  ['hornochse', 'Sie Hornochse!', ['Vous n’êtes qu’un bœuf à cornes !', 'You horned ox, sir!', '¡Es usted un buey con cuernos!', 'Vostè és un bou amb banyes!'], 4, 'r', 'tourist business', '', 'Insulter, oui, mais en vouvoyant.'],
  ['zwirn', 'Himmel, Arsch und Zwirn!', ['Ciel, cul et fil à coudre !', 'Heaven, arse and thread!', '¡Cielo, culo e hilo!', 'Cel, cul i fil!'], 5, 'l', 'tourist', 'near', 'Juron authentique. Personne n’a jamais su expliquer le fil à coudre.'],
  ['rennstrecke', 'Das ist hier keine Rennstrecke!', ['Ce n’est pas une piste de course ici !', 'This is not a racetrack!', '¡Esto no es un circuito de carreras!', 'Això no és un circuit de curses!'], 4, 'c', 'tourist business', 'sidewalk'],
  ['radweg', 'Da drüben ist der Radweg, Sie Pfeife!', ['La piste cyclable est là-bas, espèce de nouille !', 'The bike lane is over there, you pillock!', '¡El carril bici está allí, so memo!', 'El carril bici és allà, tanoca!'], 2, 'r', 'tourist sport', 'sidewalk bike'],
  ['blodmann', 'Blödmann!', ['Imbécile !', 'You prat!', '¡Tonto!', 'Beneit!'], 2, 'c', 'tourist party'],
  ['vorfahrt', 'Ich habe Vorfahrt! Ich habe immer Vorfahrt!', ['J’ai la priorité ! J’ai toujours la priorité !', 'I have right of way! Always!', '¡Tengo prioridad! ¡Siempre tengo prioridad!', 'Tinc prioritat! Sempre tinc prioritat!'], 3, 'e', 'tourist business'],
  ['tomaten', 'Haben Sie Tomaten auf den Augen?', ['Vous avez des tomates sur les yeux ?', 'Have you got tomatoes on your eyes?', '¿Tiene tomates en los ojos?', 'Que té tomàquets als ulls?'], 3, 'r', 'tourist business'],
  ['pappnase', 'Sie Pappnase!', ['Espèce de nez en carton !', 'You cardboard nose!', '¡Nariz de cartón!', 'Nas de cartró!'], 2, 'c', 'tourist business'],
  ['hohlbirne', 'Du Hohlbirne!', ['Tête creuse !', 'You airhead!', '¡Cabeza hueca!', 'Cap buit!'], 3, 'c', 'tourist party'],
  ['gehts_noch', 'Geht’s noch?', ['Ça va pas, non ?', 'Are you out of your mind?', '¿Pero qué te pasa?', 'Però què et passa?'], 2, 'c', 'tourist sport party', 'near'],
  ['nachspiel', 'Das wird ein Nachspiel haben!', ['Ça ne va pas se passer comme ça !', 'You haven’t heard the last of this!', '¡Esto no va a quedar así!', 'Això no quedarà així!'], 4, 'r', 'tourist business', 'repeat'],
  ['sandalen', 'Meine Sandalen! Die waren neu!', ['Mes sandales ! Elles étaient neuves !', 'My sandals! They were new!', '¡Mis sandalias! ¡Eran nuevas!', 'Les meves sandàlies! Eren noves!'], 3, 'e', 'tourist'],
])
const IT = rows('it', [
  ['cavolo', 'Ma che cavolo fai?', ['Mais qu’est-ce que tu fous, nom d’un chou ?', 'What the cabbage are you doing?', '¿Pero qué narices haces?', 'Però què carai fas?'], 2, 'c', 'tourist party', 'near', '« Cavolo », le chou, remplace un mot nettement moins végétal.'],
  ['mannaggia', 'Mannaggia a te e al monopattino!', ['Maudits soyez-vous, toi et ta trottinette !', 'Damn you and your scooter!', '¡Malditos seáis tú y tu patinete!', 'Maleïts tu i el patinet!'], 5, 'r', 'tourist', 'scooter'],
  ['rapa', 'Testa di rapa!', ['Tête de navet !', 'Turnip-head!', '¡Cabeza de nabo!', 'Cap de nap!'], 2, 'c', 'tourist'],
  ['pirla', 'Sei proprio un pirla!', ['T’es vraiment un couillon !', 'You really are a twit!', '¡Eres un auténtico gilipuertas!', 'Ets un tanoca de debò!'], 3, 'r', 'tourist business party', '', 'Spécialité de Milan, à servir avec la main en bec de canard.'],
  ['volpe', 'Ma chi ti ha dato la patente? Il Gatto e la Volpe?', ['Qui t’a donné le permis ? Le Chat et le Renard ?', 'Who gave you your licence? The Cat and the Fox?', '¿Quién te dio el carné? ¿El Gato y el Zorro?', 'Qui t’ha donat el carnet? El Gat i la Guineu?'], 4, 'l', 'tourist', '', 'Les deux escrocs de Pinocchio. Culture et mauvaise humeur.'],
  ['paese', 'Va’ a quel paese!', ['Va dans ce pays-là !', 'Go to that country!', '¡Vete a tomar viento!', 'Ves a escampar la boira!'], 3, 'r', 'tourist', 'repeat', 'Quel pays ? On ne le précise jamais. Mais on sait où c’est.'],
  ['miseria', 'Porca miseria!', ['Misère de misère !', 'Pig misery!', '¡Maldita sea!', 'Maleït sia!'], 2, 'c', 'tourist elder', 'fall near'],
  ['scemo', 'Ma sei scemo?', ['Mais t’es idiot ?', 'Are you stupid?', '¿Pero eres tonto?', 'Però que ets ximple?'], 3, 'c', 'tourist party local'],
  ['testa_cavolo', 'Testa di cavolo!', ['Tête de chou !', 'Cabbage-head!', '¡Cabeza de col!', 'Cap de col!'], 3, 'c', 'tourist party'],
  ['disgraziato', 'Vai piano, disgraziato!', ['Va doucement, malheureux !', 'Slow down, you wretch!', '¡Ve despacio, desgraciado!', 'Ves a poc a poc, desgraciat!'], 4, 'c', 'tourist elder business'],
  ['imbranato', 'Mamma mia, che imbranato!', ['Oh là là, quel empoté !', 'Good grief, what a klutz!', '¡Madre mía, qué patoso!', 'Mare meva, quin sapastre!'], 2, 'c', 'tourist elder'],
  ['gelato', 'Il mio gelato! Assassino!', ['Ma glace ! Assassin !', 'My ice cream! Murderer!', '¡Mi helado! ¡Asesino!', 'El meu gelat! Assassí!'], 4, 'r', 'tourist'],
  ['occhi', 'Ma gli occhi li hai comprati al mercato?', ['Tes yeux, tu les as achetés au marché ?', 'Did you buy those eyes at the market?', '¿Los ojos los compraste en el mercadillo?', 'Els ulls te’ls vas comprar al mercat?'], 4, 'e', 'tourist business'],
])

export const INSULTS: Insult[] = [...CA, ...ES, ...FR, ...EN, ...DE, ...IT]

// ---------------------------------------------------------------------------------------------------------------- Other lines
type LRow = [id: string, text: string, tr: Tr, who?: string]
const lines = (kind: LineKind, lang: Lang, a: LRow[]): StreetLine[] => a.map(([id, text, tr, who]) => ({ id: `${kind}_${lang}_${id}`, kind, lang, text: lang === 'fr' ? nb(text) : text, translation: T(tr), ...(who ? { who: who.split(' ') as Archetype[] } : {}) }))
/** what the rider says exists in the four languages of the game: he speaks the one of the player */
const rider = (kind: LineKind, a: [string, [string, string, string, string]][]) => (['fr', 'en', 'es', 'ca'] as UiLang[]).flatMap((l, n) => lines(kind, l, a.map(([id, tr]) => [id, tr[n], tr] as LRow)))
export const LINES: StreetLine[] = [
  ...lines('police_stop', 'ca', [
    ['1', 'Guàrdia Urbana! Aturi’s!', ['Police municipale ! Arrêtez-vous !', 'City police! Stop!', '¡Guardia Urbana! ¡Deténgase!', 'Guàrdia Urbana! Aturi’s!']],
    ['2', 'Alto! Baixi del vehicle!', ['Halte ! Descendez du véhicule !', 'Halt! Get off the vehicle!', '¡Alto! ¡Bájese del vehículo!', 'Alto! Baixi del vehicle!']],
    ['3', 'Vostè, el del casc! Bé, el que hauria de dur casc!', ['Vous, là, avec le casque ! Enfin, celui que vous devriez porter !', 'You, in the helmet! Well, the helmet you should be wearing!', '¡Usted, el del casco! Bueno, ¡el que debería llevarlo!', 'Vostè, el del casc!']],
    ['4', 'Aturi’s ara mateix, si us plau!', ['Arrêtez-vous tout de suite, s’il vous plaît !', 'Stop right now, please!', '¡Deténgase ahora mismo, por favor!', 'Aturi’s ara mateix, si us plau!']],
  ]),
  ...lines('police_stop', 'es', [['1', '¡Alto! ¡Guardia Urbana!', ['Halte ! Police municipale !', 'Halt! City police!', '¡Alto! ¡Guardia Urbana!', 'Alto! Guàrdia Urbana!']], ['2', '¡Oiga, usted! ¡Pare el patinete!', ['Hé, vous ! Arrêtez la trottinette !', 'Hey, you! Stop that scooter!', '¡Oiga, usted! ¡Pare el patinete!', 'Escolti! Pari el patinet!']]]),
  ...lines('police_fine', 'ca', [
    ['1', 'Dos-cents euros, i doni gràcies que avui estic de bon humor.', ['Deux cents euros, et encore, je suis de bonne humeur.', 'Two hundred euros, and that’s me in a good mood.', 'Doscientos euros, y dé gracias, que hoy estoy de buen humor.', 'Dos-cents euros, i de bon humor.']],
    ['2', 'Per la vorera, sense timbre i sense vergonya. Signi aquí.', ['Sur le trottoir, sans sonnette et sans honte. Signez ici.', 'On the pavement, no bell and no shame. Sign here.', 'Por la acera, sin timbre y sin vergüenza. Firme aquí.', 'Per la vorera, sense timbre i sense vergonya.']],
    ['3', 'Si paga avui, li fem un cinquanta per cent. Com a les rebaixes.', ['Si vous payez aujourd’hui, moins cinquante pour cent. Comme pendant les soldes.', 'Pay today and it’s fifty per cent off. Like the sales.', 'Si paga hoy, le hacemos un cincuenta por ciento de descuento. Como en las rebajas.', 'Com a les rebaixes.']],
  ]),
  ...lines('police_fine', 'es', [['1', 'Exceso de velocidad, exceso de confianza y falta de frenos.', ['Excès de vitesse, excès de confiance et défaut de freins.', 'Too much speed, too much confidence, not enough brakes.', 'Exceso de velocidad, exceso de confianza y falta de frenos.', 'Excés de velocitat, excés de confiança i manca de frens.']], ['2', 'Aquí tiene su recuerdo de Barcelona. Son cien euros.', ['Voici votre souvenir de Barcelone. Ça fait cent euros.', 'Here is your souvenir from Barcelona. One hundred euros.', 'Aquí tiene su recuerdo de Barcelona. Son cien euros.', 'Aquí té el seu record de Barcelona. Són cent euros.']]]),
  ...lines('police_chase', 'ca', [
    ['1', 'Sospitós en patinet! Repeteixo, en patinet!', ['Suspect en trottinette ! Je répète, en trottinette !', 'Suspect on a scooter! I repeat, on a scooter!', '¡Sospechoso en patinete! Repito, ¡en patinete!', 'Sospitós en patinet!']],
    ['2', 'No corri tant, que acabo de dinar!', ['Pas si vite, je sors de table !', 'Slow down, I’ve just had lunch!', '¡No corra tanto, que acabo de comer!', 'No corri tant!']],
    ['3', 'Ens veurem al dipòsit, campió!', ['On se retrouve à la fourrière, champion !', 'See you at the car pound, champ!', '¡Nos veremos en el depósito, campeón!', 'Ens veurem al dipòsit!']],
  ]),
  // over the walkie-talkie, when a patrol hits something, and when they lose the player
  ...lines('police_down', 'ca', [
    ['1', 'Central, hem topat amb mobiliari urbà. El mobiliari està bé.', ['Central, on a percuté du mobilier urbain. Le mobilier va bien.', 'Control, we’ve hit some street furniture. The furniture is fine.', 'Central, hemos chocado con mobiliario urbano. El mobiliario está bien.', 'Central, hem topat amb mobiliari urbà. El mobiliari està bé.']],
    ['2', 'Això ahir no hi era!', ['Ça, hier, c’était pas là !', 'That wasn’t there yesterday!', '¡Eso ayer no estaba!', 'Això ahir no hi era!']],
    ['3', 'Estic bé! La dignitat, no tant.', ['Je vais bien ! Ma dignité, un peu moins.', 'I’m fine! My dignity, less so.', '¡Estoy bien! La dignidad, no tanto.', 'Estic bé! La dignitat, no tant.']],
    ['4', 'I ara qui omple el formulari?', ['Et maintenant, qui remplit le formulaire ?', 'And who’s filling in the form now?', '¿Y ahora quién rellena el formulario?', 'I ara qui omple el formulari?']],
  ]),
  ...lines('police_down', 'es', [['1', 'Central, el obstáculo se ha resistido a la autoridad.', ['Central, l’obstacle a résisté à l’autorité.', 'Control, the obstacle resisted arrest.', 'Central, el obstáculo se ha resistido a la autoridad.', 'Central, l’obstacle s’ha resistit a l’autoritat.']], ['2', '¿Quién ha puesto esto aquí en medio?', ['Qui a mis ça là, au milieu ?', 'Who put this right in the way?', '¿Quién ha puesto esto aquí en medio?', 'Qui ha posat això aquí al mig?']]]),
  ...lines('police_lost', 'ca', [
    ['1', 'L’hem perdut! Algú l’ha vist? Ningú? Genial.', ['On l’a perdu ! Quelqu’un l’a vu ? Personne ? Génial.', 'We’ve lost him! Did anyone see him? No one? Great.', '¡Lo hemos perdido! ¿Alguien lo ha visto? ¿Nadie? Genial.', 'L’hem perdut! Algú l’ha vist? Ningú? Genial.']],
    ['2', 'Per on ha tirat? Ei, que jo anava darrere teu!', ['Il est parti où ? Hé, c’est moi qui te suivais !', 'Which way did he go? Hey, I was following you!', '¿Por dónde ha tirado? ¡Eh, que yo iba detrás de ti!', 'Per on ha tirat? Ei, que jo anava darrere teu!']],
    ['3', 'L’hem perdut. Un cafè?', ['On l’a perdu. Un café ?', 'We’ve lost him. Coffee?', 'Lo hemos perdido. ¿Un café?', 'L’hem perdut. Un cafè?']],
  ]),
  ...lines('police_lost', 'es', [['1', 'Se nos ha escapado. Tú di que iba en un deportivo.', ['Il nous a échappé. Toi, tu dis qu’il était en voiture de sport.', 'He got away. Just say he was in a sports car.', 'Se nos ha escapado. Tú di que iba en un deportivo.', 'Se’ns ha escapat. Tu digues que anava amb un esportiu.']]]),
  ...lines('taxi', 'es', [
    ['1', '¡Que te he visto, listo!', ['Je t’ai vu, petit malin !', 'I saw you, smart-arse!', '¡Que te he visto, listo!', 'Que t’he vist, espavilat!']],
    ['2', '¡Eh, que tengo pasaje!', ['Hé, j’ai un client !', 'Hey, I’ve got a passenger!', '¡Eh, que tengo pasaje!', 'Ei, que porto client!']],
    ['3', '¡La puerta! ¡Que me la acaban de pintar!', ['La portière ! Je viens de la faire repeindre !', 'My door! I’ve only just had it painted!', '¡La puerta! ¡Que me la acaban de pintar!', 'La porta! Que me l’acaben de pintar!']],
    ['4', '¡Treinta años de taxi y nunca había visto esto!', ['Trente ans de taxi et j’avais jamais vu ça !', 'Thirty years driving a taxi and I’ve never seen this!', '¡Treinta años de taxi y nunca había visto esto!', 'Trenta anys de taxi i mai no ho havia vist!']],
    ['5', '¡Esto con los tranvías no pasaba!', ['Avec les tramways, ça n’arrivait pas !', 'This never happened with trams!', '¡Esto con los tranvías no pasaba!', 'Amb els tramvies això no passava!']],
  ]),
  ...lines('taxi', 'ca', [['1', 'Mira que ets valent, eh!', ['T’as du culot, toi !', 'You’ve got some nerve!', '¡Mira que eres valiente, eh!', 'Mira que ets valent, eh!']], ['2', 'Ep, que el semàfor no és decoració de Nadal!', ['Hé, le feu rouge, c’est pas une déco de Noël !', 'Hey, that light isn’t a Christmas decoration!', '¡Eh, que el semáforo no es un adorno de Navidad!', 'El semàfor no és decoració!']]]),
  ...lines('waiter', 'ca', [
    ['1', 'La terrassa! Que l’acabava de parar!', ['La terrasse ! Je venais de la dresser !', 'The terrace! I’d only just laid the tables!', '¡La terraza! ¡Que la acababa de montar!', 'La terrassa!']],
    ['2', 'I aquestes braves, qui les paga?', ['Et ces patatas bravas, qui les paie ?', 'And who’s paying for these bravas?', 'Y estas bravas, ¿quién las paga?', 'I aquestes braves, qui les paga?']],
    ['3', 'Taula per a un, i per terra! Marxant!', ['Une table pour un, par terre ! Ça marche !', 'Table for one, on the floor! Coming up!', '¡Mesa para uno, y en el suelo! ¡Marchando!', 'Taula per a un, i per terra!']],
    ['4', 'Quatre cadires, dues taules i un vermut. L’hi apunto al compte!', ['Quatre chaises, deux tables et un vermouth. Je le mets sur votre note !', 'Four chairs, two tables and a vermouth. It’s on your tab!', 'Cuatro sillas, dos mesas y un vermut. ¡Se lo apunto!', 'Quatre cadires, dues taules i un vermut.']],
  ]),
  ...lines('waiter', 'es', [['1', '¡Mis croquetas!', ['Mes croquettes !', 'My croquettes!', '¡Mis croquetas!', 'Les meves croquetes!']], ['2', '¡La cuenta! ¡Que alguien le traiga la cuenta!', ['L’addition ! Que quelqu’un lui apporte l’addition !', 'The bill! Somebody bring him the bill!', '¡La cuenta! ¡Que alguien le traiga la cuenta!', 'El compte! Que algú li porti el compte!']], ['3', '¡Tenía que haber sido notario, como mi hermano!', ['J’aurais dû faire notaire, comme mon frère !', 'I should have been a notary, like my brother!', '¡Tenía que haber sido notario, como mi hermano!', 'Hauria d’haver estat notari, com el meu germà!']]]),
  ...lines('near', 'ca', [['1', 'Ei!', ['Hé !', 'Hey!', '¡Eh!', 'Ei!']], ['2', 'Compte!', ['Attention !', 'Careful!', '¡Cuidado!', 'Compte!']], ['3', 'Uep!', ['Hep !', 'Whoa!', '¡Epa!', 'Uep!']], ['4', 'Ai, mare meva!', ['Oh, mon Dieu !', 'Oh my!', '¡Ay, madre mía!', 'Ai, mare meva!']], ['5', 'Per un pèl!', ['C’était moins une !', 'By a whisker!', '¡Por los pelos!', 'Per un pèl!']]]),
  ...lines('near', 'es', [['1', '¡Eh! ¡Oye!', ['Hé ! Dis donc !', 'Hey! You!', '¡Eh! ¡Oye!', 'Ei! Escolta!']], ['2', '¡Cuidado, hombre!', ['Attention, enfin !', 'Watch it, mate!', '¡Cuidado, hombre!', 'Compte, home!']], ['3', '¡Uy, uy, uy!', ['Ouh là là !', 'Whoa, whoa!', '¡Uy, uy, uy!', 'Ui, ui, ui!']], ['4', '¡Casi, casi!', ['Presque !', 'So close!', '¡Casi, casi!', 'Gairebé!']]]),
  ...lines('near', 'fr', [['1', 'Oh là là !', ['Oh là là !', 'Oh dear!', '¡Madre mía!', 'Mare meva!']], ['2', 'Hé ! Doucement !', ['Hé ! Doucement !', 'Hey! Easy!', '¡Eh! ¡Despacio!', 'Ei! A poc a poc!']]]),
  ...lines('near', 'en', [['1', 'Whoa! Easy!', ['Holà ! Doucement !', 'Whoa! Easy!', '¡Hala! ¡Tranquilo!', 'Ep! Tranquil!']], ['2', 'Oi! Watch it!', ['Hé ! Fais gaffe !', 'Oi! Watch it!', '¡Eh! ¡Mira por dónde vas!', 'Ei! Vigila!']]]),
  ...lines('near', 'de', [['1', 'Vorsicht!', ['Attention !', 'Careful!', '¡Cuidado!', 'Compte!']]]),
  ...lines('near', 'it', [['1', 'Oh! Attento!', ['Oh ! Attention !', 'Oh! Careful!', '¡Oh! ¡Cuidado!', 'Oh! Compte!']]]),
  ...lines('gasp', 'ca', [['1', 'Uf!', ['Ouf !', 'Phew!', '¡Uf!', 'Uf!']], ['2', 'Oh!', ['Oh !', 'Oh!', '¡Oh!', 'Oh!']], ['3', 'Ui!', ['Ouille !', 'Ooh!', '¡Uy!', 'Ui!']], ['4', 'Ah!', ['Ah !', 'Ah!', '¡Ah!', 'Ah!']]]),
  ...lines('scream', 'ca', [['1', 'Aaaaaaah!', ['Aaaaah !', 'Aaaaah!', '¡Aaaaah!', 'Aaaaah!']], ['2', 'Aiaiaiai!', ['Aïe aïe aïe !', 'Ow ow ow!', '¡Ayayayay!', 'Aiaiaiai!']], ['3', 'Uoooooooh!', ['Wouooooh !', 'Whoooooah!', '¡Uoooooh!', 'Uooooooh!']], ['4', 'Noooooooo!', ['Nooooon !', 'Noooooo!', '¡Nooooooo!', 'Nooooooo!']], ['5', 'Ieeeeeeeh!', ['Iiiiiiih !', 'Eeeeeek!', '¡Iiiiiih!', 'Ieeeeeeh!']]]),
  ...rider('player_fall', [
    ['1', ['Aïe aïe aïe !', 'Ow ow ow!', '¡Ay, ay, ay!', 'Ai, ai, ai!']],
    ['2', ['Tout va bien ! Tout va bien.', 'I’m fine! I’m fine.', '¡Estoy bien! Estoy bien.', 'Estic bé! Estic bé.']],
    ['3', ['C’était prévu.', 'I meant to do that.', 'Estaba previsto.', 'Ho he fet expressament.']],
    ['4', ['Mon coccyx !', 'My tailbone!', '¡Mi coxis!', 'El meu còccix!']],
    ['5', ['Qui a mis ce trottoir ici ?', 'Who put this kerb here?', '¿Quién ha puesto aquí esta acera?', 'Qui ha posat aquí aquesta vorera?']],
    ['6', ['Je sens plus mon genou. Ah si. Aïe.', 'Can’t feel my knee. Oh wait. Ow.', 'No siento la rodilla. Ah, sí. Ay.', 'No em sento el genoll. Ah, sí. Ai.']],
    ['7', ['J’espère que personne n’a filmé.', 'I hope nobody filmed that.', 'Espero que nadie lo haya grabado.', 'Espero que ningú no ho hagi gravat.']],
    ['8', ['Et la caution de la trottinette, elle est où ?', 'There goes the scooter deposit.', 'Adiós a la fianza del patinete.', 'Adeu a la fiança del patinet.']],
  ]),
  ...rider('player_hit', [['1', ['Pardon ! Pardon pardon pardon !', 'Sorry! Sorry sorry sorry!', '¡Perdón! ¡Perdón, perdón!', 'Perdó! Perdó, perdó!']], ['2', ['Désolé ! Les freins sont en option !', 'Sorry! Brakes are optional!', '¡Lo siento! ¡Los frenos son opcionales!', 'Ho sento! Els frens són opcionals!']], ['3', ['Oups ! Perdó ! Perdón ! Sorry !', 'Oops! Perdó! Perdón! Pardon!', '¡Uy! ¡Perdó! ¡Pardon! ¡Sorry!', 'Ui! Perdón! Pardon! Sorry!']]]),
  // what the rider answers to somebody who insults him: only things that a rider would say to a pedestrian
  ...rider('player_answer', [
    ['1', ['Et la sonnette, tu l’as prise pour un marchand de glaces ?', 'What did you think the bell was, an ice cream van?', '¿Y el timbre qué creías que era, el de los helados?', 'I el timbre, què et pensaves que era, el dels gelats?']],
    ['2', ['Regarde devant toi, pas ton téléphone !', 'Eyes up! The phone can wait!', '¡Mira al frente y no al móvil!', 'Mira endavant i no el mòbil!']],
    ['3', ['T’es pas un piéton, t’es un rond-point !', 'You’re not a pedestrian, you’re a roundabout!', '¡Tú no eres un peatón, eres una rotonda!', 'Tu no ets un vianant, ets una rotonda!']],
    ['4', ['Bouge de là, statue de la Rambla !', 'Move it, you living statue!', '¡Muévete, estatua de la Rambla!', 'Mou-te, estàtua de la Rambla!']],
    ['5', ['Même une tortue l’aurait évité !', 'A tortoise would have dodged that!', '¡Una tortuga lo habría esquivado!', 'Una tortuga ho hauria esquivat!']],
    ['6', ['Range ta langue, elle traîne dans mes roues !', 'Mind your tongue, it’s caught in my wheels!', '¡Recoge la lengua, que se me enreda en las ruedas!', 'Recull la llengua, que se m’enreda a les rodes!']],
    ['7', ['Moi au moins, j’ai un casque !', 'At least I’m wearing a helmet!', '¡Yo al menos llevo casco!', 'Jo almenys porto casc!']],
    ['8', ['Plus fort, on t’entend pas au Tibidabo !', 'Louder! They can’t hear you up on Tibidabo!', '¡Más alto, que en el Tibidabo no te oyen!', 'Més fort, que al Tibidabo no et senten!']],
    ['9', ['Les plaintes, c’est à la mairie, guichet douze !', 'Complaints go to city hall, window twelve!', '¡Las quejas, al ayuntamiento, ventanilla doce!', 'Les queixes, a l’ajuntament, finestreta dotze!']],
    ['10', ['Quel cinéma ! Le Barça va te recruter !', 'What a dive! Barça will sign you!', '¡Qué teatro! ¡Te va a fichar el Barça!', 'Quin teatre! Et fitxarà el Barça!']],
    ['11', ['Et toi, t’as le permis de marcher ?', 'Who gave you a walking licence?', '¿Y a ti quién te ha dado el carné de peatón?', 'I a tu qui t’ha donat el carnet de vianant?']],
    ['12', ['Je freine pour les pigeons, pas pour les cloches !', 'I brake for pigeons, not for plonkers!', '¡Yo freno por las palomas, no por los merluzos!', 'Jo freno pels coloms, no pels capsigranys!']],
    ['13', ['Mets ton clignotant quand tu changes de trottoir !', 'Try indicating before you change direction!', '¡Pon el intermitente cuando cambies de acera!', 'Posa l’intermitent quan canviïs de vorera!']],
    ['14', ['Rentre chez toi, ta soupe refroidit !', 'Go home, your soup’s getting cold!', '¡Vete a casa, que se te enfría la sopa!', 'Ves a casa, que se’t refreda l’escudella!']],
    ['15', ['T’insultes comme un GPS : toujours trop tard !', 'You insult like a satnav: always too late!', '¡Insultas como un GPS: siempre tarde!', 'Insultes com un GPS: sempre tard!']],
    ['16', ['C’est tout ? Ma grand-mère insulte mieux que ça !', 'Is that all? My gran swears better than that!', '¿Eso es todo? ¡Mi abuela insulta mejor!', 'Això és tot? La meva àvia insulta millor!']],
    ['17', ['Désolé, j’écoute que les gens qui ont des roues !', 'Sorry, I only listen to people with wheels!', '¡Lo siento, solo escucho a gente con ruedas!', 'Ho sento, només escolto gent amb rodes!']],
    ['18', ['Pousse-toi, j’ai pas toute la journée !', 'Shift! I haven’t got all day!', '¡Aparta, que no tengo todo el día!', 'Aparta’t, que no tinc tot el dia!']],
    ['19', ['Achète-toi des yeux !', 'Buy yourself some eyes!', '¡Cómprate unos ojos!', 'Compra’t uns ulls!']],
    ['20', ['Tu marches en zigzag et c’est moi le danger ?', 'You walk in zigzags and I’m the menace?', '¡Andas haciendo eses y el peligro soy yo!', 'Camines fent esses i el perill soc jo!']],
  ]),
  ...rider('player_water', [['1', ['Elle est froide ! Elle est froide !', 'It’s cold! It’s cold!', '¡Está fría! ¡Está fría!', 'És freda! És freda!']], ['2', ['Au moins, il n’y a pas de piétons.', 'At least there are no pedestrians.', 'Al menos no hay peatones.', 'Almenys no hi ha vianants.']]]),
  ...lines('courtesy', 'ca', [['1', 'Passa, passa!', ['Passe, passe !', 'Go ahead!', '¡Pasa, pasa!', 'Passa, passa!']], ['2', 'Gràcies, maco!', ['Merci, mon grand !', 'Thanks, dear!', '¡Gracias, majo!', 'Gràcies, maco!']], ['3', 'Mira, un que frena! Un miracle!', ['Tiens, un qui freine ! Un miracle !', 'Look, one that brakes! A miracle!', '¡Mira, uno que frena! ¡Un milagro!', 'Mira, un que frena!']]]),
  ...lines('courtesy', 'es', [['1', '¡Gracias, guapo!', ['Merci, beau gosse !', 'Thanks, handsome!', '¡Gracias, guapo!', 'Gràcies, maco!']], ['2', '¡Así da gusto!', ['Ça fait plaisir !', 'Now that’s nice!', '¡Así da gusto!', 'Així fa goig!']]]),
]

// ---------------------------------------------------------------------------------------------------------------- Lookup and picking
const BY_ID = new Map<string, Insult | StreetLine>([...INSULTS, ...LINES].map(l => [l.id, l]))
export const getLine = (id: string) => BY_ID.get(id)
export const getInsult = (id: string) => { const l = BY_ID.get(id); return l && 'rarity' in l ? l : undefined }
export const RARITY_COLOR: Record<Rarity, string> = { commun: '#c9c2b4', rare: '#6fb3c9', epique: '#c98a3a', legendaire: '#d8483a' }
export const RARITY_POINTS: Record<Rarity, number> = { commun: 50, rare: 120, epique: 300, legendaire: 1000 }

/** m/s to 1..5 (a scooter does 7 m/s) */
export const speedLevel = (v: number) => (v < 2 ? 1 : v < 4 ? 2 : v < 6.5 ? 3 : v < 9.5 ? 4 : 5)
/** Which languages a pedestrian of this kind speaks, weighted. Tourists keep one language for life: pass it as `lang`. */
export const LANG_WEIGHTS: Record<Archetype, Partial<Record<Lang, number>>> = {
  local: { ca: 5, es: 4, en: .5, fr: .4, it: .4, de: .2 }, elder: { ca: 6, es: 4 }, worker: { ca: 4, es: 5.5, it: .3, fr: .2 }, waiter: { ca: 4.5, es: 4.5, it: .6, fr: .2, en: .2 }, business: { ca: 5, es: 5, fr: .4, de: .3 },
  party: { ca: 3, es: 4, en: 1.5, fr: .7, it: .6, de: .5 }, sport: { ca: 5, es: 4, en: .6, de: .4 }, police: { ca: 6, es: 4 }, tourist: { fr: 3.5, en: 4, de: 2, it: 2 },
}
export function pickLang(a: Archetype, rand: () => number): Lang {
  const w = Object.entries(LANG_WEIGHTS[a] ?? LANG_WEIGHTS.local) as [Lang, number][]; let r = rand() * w.reduce((s, x) => s + x[1], 0)
  for (const [l, k] of w) if ((r -= k) <= 0) return l
  return w[0][0]
}
const RAR_W: Record<Rarity, number> = { commun: 1, rare: .5, epique: .22, legendaire: .09 }
export interface PickOpts {
  archetype: Archetype | string; lang?: Lang
  /** relative speed at impact, m/s */
  speed: number
  context?: InsultContext | InsultContext[]
  /** how many times each insult was already heard (the collection): unseen ones are favoured */
  seenCounts?: Record<string, number> | Map<string, number>
  rand: () => number
  /** lines that make no sense for this person */ not?: Set<string>
}
/** Insults of the album that also work in the mouth of the rider. All the others are complaints about a rider: he never says them. */
const RIDER_OK: Partial<Record<Lang, string>> = {
  ca: 'malparit quoniam capsigrany cap_de_suro ves_a_cagar cagar_via que_et_bombin torracollons gamarus bocamoll tros_ase ruc_encarrec somiatruites pastar_fang escampar_boira setciencies moniato bon_vent pomes_agres llepafils carallot carbassa soca conill enze',
  es: 'gilipollas capullo soplagaitas mamarracho tontolaba cantamananas bellota merluzo cenutrio percebe berzotas melon chorlito esparragos porra morcilla saco pires contrabando abundio hervor calcetin abrazafarolas zopenco tarugo cebollino punetas chaleco compre',
  fr: 'bourricot andouille abruti patate connard oeuf gaufres cornichon buse banane pignouf cretin', en: 'muppet wanker plonker numpty haporth jackass pillock spanner doughnut wombat',
}
/** What the rider answers, in his language: two times out of three a line of his own */
export function pickAnswer(lang: Lang, rand: () => number): Insult | StreetLine {
  if (rand() < .67) return pickLine('player_answer', rand, lang); const ok = new Set((RIDER_OK[lang] ?? '').split(' ').map(i => `${lang}_${i}`)), P = INSULTS.filter(i => ok.has(i.id)), fresh = P.filter(i => !recent.includes(i.id)), src = fresh.length ? fresh : P; if (!src.length) return pickLine('player_answer', rand, lang)
  const l = src[Math.floor(rand() * src.length)]; recent.push(l.id); while (recent.length > MEMORY) recent.shift(); return l
}
/** nobody repeats one of the last lines heard */
const MEMORY = 30
const recent: string[] = []
const speaks = (i: Insult, a: string) => i.who.includes(a as Archetype)
/** Weighted choice: right person, right language, level close to the impact, matching context, unseen first, never one of the last ones heard. */
export function pickInsult(o: PickOpts): Insult {
  const lang = o.lang ?? pickLang(o.archetype as Archetype, o.rand), lv = speedLevel(o.speed), ctx = new Set(([] as InsultContext[]).concat(o.context ?? []))
  const seen = (id: string) => (o.seenCounts instanceof Map ? o.seenCounts.get(id) : o.seenCounts?.[id]) ?? 0
  const inLang = INSULTS.filter(i => i.lang === lang && !o.not?.has(i.id)), mine = inLang.filter(i => speaks(i, o.archetype)), pool = mine.length > 3 ? mine : inLang
  let total = 0; const w: number[] = []
  for (const i of pool) {
    let k = RAR_W[i.rarity] * [1, .7, .28, .08, .03][Math.abs(i.level - lv)]
    if (i.context?.length) k *= i.context.some(c => ctx.has(c)) ? 3.2 : i.context.some(c => c === 'terrace' || c === 'fall' || c === 'bike' || c === 'scooter' || c === 'sidewalk') ? .12 : .45
    const n = seen(i.id); k *= n === 0 ? 1.8 : 1 / (1 + .35 * n)
    if (recent.includes(i.id)) k *= .015
    w.push(k); total += k
  }
  let r = o.rand() * total, pick = pool[pool.length - 1]
  for (let j = 0; j < pool.length; j++) if ((r -= w[j]) <= 0) { pick = pool[j]; break }
  recent.push(pick.id); while (recent.length > MEMORY) recent.shift()
  return pick
}
/** Any non collected line: police, taxi, near miss, scream... Falls back on another language when that one has none. */
export function pickLine(kind: LineKind, rand: () => number, lang?: Lang): StreetLine {
  const all = LINES.filter(l => l.kind === kind), pool = lang ? all.filter(l => l.lang === lang) : all, src = pool.length ? pool : all
  let p = src[Math.floor(rand() * src.length)]
  for (let k = 0; k < 12 && recent.includes(p.id) && src.length > 1; k++) p = src[Math.floor(rand() * src.length)]
  recent.push(p.id); while (recent.length > MEMORY) recent.shift()
  return p
}
