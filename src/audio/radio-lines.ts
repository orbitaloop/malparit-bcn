/** What the radio says between two songs: idents, parody announcements, traffic news. Spoken only on the radio, never collected.
 *  Pure data, no import: pipeline/voices.py reads it through Node. Invented brands only.
 *  voice: who reads it (see CAST in pipeline/voices.py). kind: ident = station name, ad = fake advert, talk = host between songs, news = traffic flash */
export type StationId = 'rambla' | 'eixample' | 'raval'
export interface RadioLine { id: string; station: StationId | 'any'; kind: 'ident' | 'ad' | 'talk' | 'news'; lang: 'ca' | 'es'; voice: string; text: string; fr: string; /** English, Spanish, Catalan; empty in the language that is spoken */ tr: [en: string, es: string, ca: string] }
/** what the subtitles say in English, Spanish and Catalan */
const TR: Record<string, [en: string, es: string, ca: string]> = {
  rambla_1: ['Ràdio Rambla! The rumba that never brakes.', '¡Radio Rambla! La rumba que no frena.', ''],
  rambla_2: ['Radio Rambla! Handclaps, guitar, and mind your bag.', '', 'Ràdio Rambla! Palmes, guitarra, i compte amb la bossa.'],
  rambla_3: ['Ràdio Rambla. If you can’t dance, at least get out of the way.', 'Radio Rambla. Si no sabes bailar, por lo menos apártate.', ''],
  rambla_t1: ['The next one is for Mrs Montserrat, who has brought down three scooters with her shopping bag.', 'Dedicamos la próxima a la señora Montserrat, que ha tumbado tres patinetes con la bolsa de la compra.', ''],
  rambla_t2: ['A neighbour writes to ask us to turn the music down. So here come two rumbas in a row.', '', 'Ens escriu un veí: que abaixem la música. Doncs ara, dues rumbes seguides.'],
  eixample_1: ['Eixample FM. Music that cuts corners.', 'Eixample FM. Música para chaflanes.', ''],
  eixample_2: ['Eixample FM. Straight ahead, all the way to the sea.', '', 'Eixample FM. Tot recte, fins al mar.'],
  eixample_3: ['Eixample FM. The sun goes down, and the light is still red.', 'Eixample FM. Se pone el sol, y el semáforo sigue en rojo.', ''],
  eixample_t1: ['Almost nine in the evening, twenty-six degrees, and not one free table outside.', 'Son casi las nueve de la noche, veintiséis grados, y ni un solo sitio en la terraza.', ''],
  eixample_t2: ['If you are listening to this on a scooter, take your headphones off. And get off the pavement.', '', 'Si escolta això en patinet, tregui’s els auriculars. I baixi de la vorera.'],
  raval_1: ['Ràdio Raval. For those who are not asleep yet.', 'Radio Raval. Para los que aún no duermen.', ''],
  raval_2: ['Radio Raval. Keep it down, think of the neighbours.', '', 'Ràdio Raval. Fluixet, que hi ha veïns.'],
  raval_3: ['Ràdio Raval. The washing on the line, and the heart too.', 'Radio Raval. La ropa tendida, y el corazón también.', ''],
  raval_t1: ['A listener asks whether falling in love is worth it. First, check the price of flats.', '', 'Un oient pregunta si val la pena enamorar-se. Primer, miri el preu del pis.'],
  raval_t2: ['Tomorrow it will rain, or not. In Barcelona you never know. Two drops, and every moped stays at home.', 'Mañana lloverá, o no. En Barcelona nunca se sabe. Dos gotas, y todo el mundo sin moto.', ''],
  ad_pis: ['Looking for a flat in Barcelona? Miracle Flats! Ten square metres, very bright: the fridge has a light. 1,300 euros. Pet not included, because it won’t fit!', '', 'Busca pis a Barcelona? Pisos Miracle! Deu metres quadrats, molt lluminós: la nevera té llum. Mil tres-cents euros. Mascota no inclosa, perquè no hi cap!'],
  ad_habitacio: ['Interior room to let, with a view of another interior room. 900 euros. Quiet people only: no dog, no job, payslip required.', 'Alquilamos habitación interior con vistas a otra habitación interior. Novecientos euros. Solo gente tranquila, sin perro, sin trabajo y con nómina.', ''],
  ad_sangria: ['Sangría El Guiri. A litre of ice, one sad orange, and fourteen euros. Nobody’s original recipe!', '', 'Sangria El Guiri. Un litre de gel, una taronja trista i catorze euros. La recepta original de ningú!'],
  ad_patinet: ['The City Council reminds you: on the pavement, 200 euros. No bell, 100. With headphones, 100 more. Collect them all!', '', 'L’Ajuntament li recorda: per la vorera, dos-cents euros. Sense timbre, cent. Amb auriculars, cent més. Col·leccioni-les totes!'],
  ad_asseguranca: ['Trompada Insurance. We cover falls, slips and wounded pride. You can call us from the ground.', 'Seguros Trompada. Cubrimos caídas, resbalones y orgullo herido. Ya nos llamará usted desde el suelo.', ''],
  ad_paella: ['Paella at six in the evening? With a photo on the menu? The Microwave Restaurant! Right on the Rambla, and not even sorry.', '', 'Paella a les sis de la tarda? Amb foto a la carta? Restaurant El Microones! En plena Rambla, i amb tota la barra.'],
  ad_genolls: ['The Knees Pharmacy: we have plasters, iodine, and a psychologist for your mother. Open twenty-four hours, like you.', 'Farmacia Rodillas: tenemos tiritas, yodo, y un psicólogo para su madre. Abierto veinticuatro horas, como usted.', ''],
  ad_app: ['Download Patinyà, the app that tells you where you left your scooter. Clue: in the way.', '', 'Descarregui’s Patinyà, l’aplicació que li diu on ha aparcat el patinet. Pista: al mig.'],
  news_1: ['Traffic. Queues on the Gran Via because of a courier, two suitcases and a pigeon that refuses to leave.', 'Tráfico. Retenciones en la Gran Via por un repartidor, dos maletas y una paloma que no quiere irse.', ''],
  news_2: ['Traffic. A scooter is going the wrong way down the Diagonal. A witness says: one? Hundreds!', '', 'Trànsit. Un patinet circula en sentit contrari per la Diagonal. Un testimoni assegura: un? Centenars!'],
  news_3: ['Breaking news: the Sagrada Família is almost finished. My grandfather says so, and so did his.', 'Última hora: la Sagrada Familia ya casi está terminada. Lo dice mi abuelo, y ya lo decía el suyo.', ''],
}
const L = (id: string, station: RadioLine['station'], kind: RadioLine['kind'], lang: 'ca' | 'es', voice: string, text: string, fr: string): RadioLine => ({ id: 'radio_' + id, station, kind, lang, voice, text, fr, tr: TR[id] ?? ['', '', ''] })
export const RADIO_LINES: RadioLine[] = [
  L('rambla_1', 'rambla', 'ident', 'ca', 'host_m', 'Ràdio Rambla! La rumba que no frena.', 'Radio Rambla ! La rumba qui ne freine pas.'),
  L('rambla_2', 'rambla', 'ident', 'es', 'host_f', '¡Radio Rambla! Palmas, guitarra, y ojo con el bolso.', 'Radio Rambla ! Palmas, guitare, et surveillez votre sac.'),
  L('rambla_3', 'rambla', 'ident', 'ca', 'host_f', 'Ràdio Rambla. Si no saps ballar, almenys aparta’t.', 'Radio Rambla. Si tu ne sais pas danser, au moins pousse-toi.'),
  L('rambla_t1', 'rambla', 'talk', 'ca', 'host_m', 'Dediquem la propera a la senyora Montserrat, que ha fet caure tres patinets amb la bossa de la compra.', 'La prochaine est pour madame Montserrat, qui a fait tomber trois trottinettes avec son sac de courses.'),
  L('rambla_t2', 'rambla', 'talk', 'es', 'host_f', 'Nos escribe un vecino: que bajemos la música. Pues ahora, dos rumbas seguidas.', 'Un voisin nous écrit de baisser la musique. Alors voilà deux rumbas de suite.'),
  L('eixample_1', 'eixample', 'ident', 'ca', 'host_f', 'Eixample efa ema. Música per a xamfrans.', 'Eixample FM. De la musique pour les pans coupés.'),
  L('eixample_2', 'eixample', 'ident', 'es', 'host_m2', 'Eixample efe eme. Todo recto, hasta el mar.', 'Eixample FM. Toujours tout droit, jusqu’à la mer.'),
  L('eixample_3', 'eixample', 'ident', 'ca', 'host_f', 'Eixample efa ema. El sol es pon, i el semàfor segueix vermell.', 'Eixample FM. Le soleil se couche et le feu est toujours rouge.'),
  L('eixample_t1', 'eixample', 'talk', 'ca', 'host_f', 'Són gairebé les nou del vespre, vint-i-sis graus, i ni un sol lloc a la terrassa.', 'Il est presque neuf heures du soir, vingt-six degrés, et plus une place en terrasse.'),
  L('eixample_t2', 'eixample', 'talk', 'es', 'host_m2', 'Si está escuchando esto en patinete, quítese los auriculares. Y baje de la acera.', 'Si vous écoutez ceci en trottinette, enlevez vos écouteurs. Et descendez du trottoir.'),
  L('raval_1', 'raval', 'ident', 'ca', 'night_m', 'Ràdio Raval. Per als que encara no dormen.', 'Radio Raval. Pour ceux qui ne dorment pas encore.'),
  L('raval_2', 'raval', 'ident', 'es', 'night_f', 'Radio Raval. Bajito, que hay vecinos.', 'Radio Raval. Moins fort, il y a des voisins.'),
  L('raval_3', 'raval', 'ident', 'ca', 'night_m', 'Ràdio Raval. La roba estesa i el cor també.', 'Radio Raval. Le linge étendu, et le cœur aussi.'),
  L('raval_t1', 'raval', 'talk', 'es', 'night_f', 'Un oyente pregunta si vale la pena enamorarse. Primero, mire el precio del piso.', 'Un auditeur demande si ça vaut la peine de tomber amoureux. Regardez d’abord le prix de l’appartement.'),
  L('raval_t2', 'raval', 'talk', 'ca', 'night_m', 'Demà plourà, o no. A Barcelona mai no se sap. Dues gotes, i tothom sense moto.', 'Demain il pleuvra, ou pas. À Barcelone on ne sait jamais. Deux gouttes, et plus personne à scooter.'),
  // parody adverts
  L('ad_pis', 'any', 'ad', 'es', 'ad_f', '¿Busca piso en Barcelona? ¡Pisos Milagro! Diez metros cuadrados, muy luminoso: la nevera tiene luz. Mil trescientos euros. ¡Mascota no incluida, porque no cabe!', 'Vous cherchez un appartement ? Appartements Miracle ! Dix mètres carrés, très lumineux : il y a une lumière dans le frigo. 1 300 euros. Animal non compris : il ne rentrerait pas !'),
  L('ad_habitacio', 'any', 'ad', 'ca', 'ad_m', 'Lloguem habitació interior amb vistes a una altra habitació interior. Nou-cents euros. Només gent tranquil·la, sense gos, sense feina i amb nòmina.', 'Chambre sur cour avec vue sur une autre chambre sur cour. 900 euros. Personnes calmes uniquement, sans chien, sans travail et avec fiche de paie.'),
  L('ad_sangria', 'any', 'ad', 'es', 'ad_m2', 'Sangría El Guiri. Un litro de hielo, una naranja triste, y catorce euros. Sangría El Guiri: ¡la receta original de nadie!', 'Sangria El Guiri. Un litre de glaçons, une orange triste, et 14 euros. La recette originale de personne !'),
  L('ad_patinet', 'any', 'ad', 'es', 'ad_f', 'El Ayuntamiento le recuerda: por la acera, doscientos euros. Sin timbre, cien. Con auriculares, cien más. ¡Colecciónelas todas!', 'La mairie vous rappelle : sur le trottoir, 200 euros. Sans sonnette, 100. Avec écouteurs, 100 de plus. Collectionnez-les toutes !'),
  L('ad_asseguranca', 'any', 'ad', 'ca', 'ad_f', 'Assegurances Trompada. Cobrim caigudes, relliscades i orgull ferit. Assegurances Trompada: ja ens truca vostè des de terra.', 'Assurances Trompada. Nous couvrons les chutes, les glissades et l’amour-propre. Appelez-nous directement du sol.'),
  L('ad_paella', 'any', 'ad', 'es', 'ad_m2', '¿Paella a las seis de la tarde? ¿Con foto en la carta? ¡Restaurante El Microondas! En plena Rambla, y con toda la cara.', 'Une paella à six heures du soir ? Avec photo sur la carte ? Restaurant Le Micro-ondes ! En pleine Rambla, et sans aucune honte.'),
  L('ad_genolls', 'any', 'ad', 'ca', 'ad_m', 'Farmàcia Genolls: tenim tirites, iode, i un psicòleg per a la mare. Obert vint-i-quatre hores, com vostè.', 'Pharmacie des Genoux : pansements, iode, et un psychologue pour maman. Ouvert 24 heures sur 24, comme vous.'),
  L('ad_app', 'any', 'ad', 'es', 'ad_f', 'Descargue Patinyà, la aplicación que le dice dónde aparcó el patinete. Pista: en medio.', 'Téléchargez Patinyà, l’appli qui vous dit où vous avez garé la trottinette. Indice : au milieu du passage.'),
  L('news_1', 'any', 'news', 'ca', 'host_f', 'Trànsit. Retencions a la Gran Via per un repartidor, dues maletes i un colom que no vol marxar.', 'Info trafic. Bouchon sur la Gran Via à cause d’un livreur, de deux valises et d’un pigeon qui refuse de partir.'),
  L('news_2', 'any', 'news', 'es', 'host_m2', 'Tráfico. Un patinete circula en sentido contrario por la Diagonal. Un testigo asegura: ¿uno? ¡Cientos!', 'Info trafic. Une trottinette circule à contresens sur la Diagonal. Un témoin : « Une ? Des centaines ! »'),
  L('news_3', 'any', 'news', 'ca', 'host_m', 'Última hora: la Sagrada Família ja gairebé està acabada. Ho diu el meu avi, i ja ho deia el seu.', 'Dernière minute : la Sagrada Família est presque terminée. C’est mon grand-père qui le dit, et le sien le disait déjà.'),
]
