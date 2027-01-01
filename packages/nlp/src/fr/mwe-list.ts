// Hand-written French multi-word expressions (general knowledge, not copied from any list).
// Words are matched by lemma, so write base forms ("avoir envie de" also finds "j'ai eu envie d'").
// "se" stands for any reflexive pronoun ("je me lève", "lève-toi"); " … " for up to three words.
// Every one needs a Spanish meaning in data/fr-es/expressions.txt (a test checks it).

const STRUCTURES_A1 = `
il y a|y a|est-ce que|qu'est-ce que|qu'est-ce qui|parce que|tout le monde|s'il te plaît
s'il vous plaît|d'accord|un peu de|beaucoup de|à côté de|en face de|à droite|à gauche|c'est-à-dire
ne … pas du tout|avoir faim|avoir soif|avoir froid|avoir chaud|avoir sommeil|avoir peur
avoir raison|avoir tort|avoir besoin de|avoir envie de|avoir mal à|faire du sport|faire attention
faire les courses|s'appeler|se lever|se coucher|se réveiller|se laver|s'habiller|bon appétit
bonne chance|bonne nuit|à bientôt|à demain|à tout à l'heure|pas mal|ça va
`;

const STRUCTURES_A2 = `
ne … plus|ne … que|venir de|être en train de|avoir l'air|avoir lieu|avoir hâte de|avoir le temps
avoir de la chance|avoir honte|avoir l'habitude de|avoir le droit de|avoir du mal à|tout de suite
tout à l'heure|tout à fait|tout à coup|tout d'un coup|d'abord|d'habitude|d'ailleurs|en retard
en avance|à l'heure|à peu près|à cause de|grâce à|au lieu de|au moins|au fait|au bout de
au milieu de|en fait|en effet|en général|de temps en temps|en même temps|quand même|bien sûr
plus tard|n'importe quoi|n'importe qui|n'importe où|n'importe quel|n'importe comment|il faut
il vaut mieux|ça suffit|ça fait longtemps|ça marche|ça dépend|ça y est|faire partie de
faire la queue|faire la cuisine|faire la vaisselle|faire le ménage|faire peur|faire mal
faire semblant|faire la fête|faire confiance|faire exprès|faire plaisir|prendre soin de
prendre une douche|prendre rendez-vous|prendre une décision|poser une question|passer un examen
rendre visite|laisser … tranquille|laisser tomber|tomber amoureux|tomber malade|tomber en panne
être d'accord|être en colère|être au courant|être pressé|vouloir dire|aller chercher
venir chercher|entendre parler de|il n'y a pas de quoi|pas de problème|pas du tout|pas encore
non plus|moi non plus|tant mieux|tant pis|ce n'est pas grave|c'est pas grave|s'en aller
se dépêcher|se taire|s'asseoir|se souvenir de|se tromper|s'inquiéter|se calmer|se marier|se passer
s'ennuyer|s'amuser|se promener|se reposer|se sentir|s'occuper de|se battre|se cacher|s'arrêter
s'excuser|se moquer de|se disputer
`;

const STRUCTURES_B1 = `
en avoir marre|en avoir assez|en vouloir à|en avoir besoin|y arriver|y aller|tenir à
tenir compte de|se rendre compte|se mettre à|se mettre en colère|se mettre d'accord|se débrouiller
se débarrasser de|se servir de|se méfier de|se plaindre|se fâcher|s'énerver|s'en sortir
s'en occuper|s'en foutre|s'en ficher|s'en faire|s'en souvenir|s'en prendre à|s'y prendre
s'y connaître|s'y faire|s'y attendre|s'attendre à|s'entendre|s'enfuir|s'échapper|s'évanouir
s'apercevoir|s'habituer à|s'intéresser à|se foutre de|se ficher de|se faire avoir|se faire mal
se faire virer|se passer de|se tirer|se casser|se barrer|se détendre|se rappeler|faire gaffe
faire la tête|faire la gueule|faire la connaissance de|faire demi-tour|faire l'affaire
faire de son mieux|faire un tour|faire chier|faire l'amour|faire signe|faire preuve de
faire face à|faire la paix|faire la grasse matinée|donner envie|donner un coup de main
donner rendez-vous|coup de main|coup de fil|coup de foudre|coup d'œil|coup de feu|coup de pied
coup de poing|coup de soleil|passer un coup de fil|jeter un coup d'œil|jeter un œil
valoir la peine|valoir le coup|ça vaut le coup|ça m'est égal|ça ne fait rien|ça te dit
ça veut dire|ça m'étonnerait|ça n'a rien à voir|avoir à voir avec|avoir beau
avoir affaire à|avoir de quoi|avoir confiance en|avoir intérêt à|prendre … au sérieux
prendre … en charge|prendre son temps|prendre la parole|prendre l'air|prendre la fuite
mettre … à la porte|mettre … au courant|mettre fin à|mettre la table|mettre … de côté
tenir … au courant|tenir parole|tenir bon|rendre … fou|rendre service|rendre … heureux
perdre du temps|perdre la tête|gagner sa vie|gagner du temps|être à l'aise|être mal à l'aise
être en forme|être de retour|être censé|être sur le point de|être capable de|être obligé de
être à bout|être bourré|au cas où|au fond|au courant|au secours|au revoir|au contraire|au pire
au début|au fur et à mesure|à part|à propos de|à partir de|à force de|à moitié|à nouveau|à travers
à l'envers|à l'étranger|à l'époque|à l'aide|à fond|à poil|à table|de nouveau|de toute façon
de rien|de plus en plus|de moins en moins|de la part de|de bonne heure|de loin|en tout cas|en plus
en colère|en panne|en cours|en vrai|en bas|en haut|en dehors de|en cas de|en route|en ce moment
en train de|par hasard|par contre|par exemple|par cœur|par terre|pour de vrai|pour l'instant
pour rien|sans doute|sans blague|sans cesse|sans arrêt|sauf si|à moins que|bien que|pourvu que
afin de|dès que|tant que|tandis que|alors que|jusqu'à ce que|c'est pour ça que|c'est parti
c'est dommage|c'est la vie|n'est-ce pas|tu parles|dis donc|vas-y|on y va
qu'est-ce qui se passe|quoi que ce soit|tout droit|tout seul|tout compte fait|la plupart de
plein de|un tas de|petit ami|petit déjeuner|beau gosse|fou rire|boîte de nuit
pomme de terre|salle de bains|carte bleue|poser un lapin
`;

const IDIOMS_B2 = `
en avoir ras le bol|en avoir plein le dos|avoir le cafard|avoir la flemme|avoir la trouille
avoir la pêche|avoir la gueule de bois|gueule de bois|avoir du culot|avoir un faible pour
avoir le coup de foudre|avoir un coup de barre|avoir du pain sur la planche
avoir les yeux plus gros que le ventre|avoir un chat dans la gorge|avoir d'autres chats à fouetter
avoir la tête dans les nuages|avoir la tête ailleurs|avoir le cœur sur la main
avoir le mal du pays|avoir le mal de mer|avoir le dernier mot|avoir les boules|avoir les jetons
avoir bon dos|avoir un poil dans la main|casser les pieds|casser la croûte|casser la gueule
casser la figure|se casser la tête|se casser la gueule|se casser la figure|se creuser la tête
se mettre le doigt dans l'œil|se jeter à l'eau|se serrer la ceinture|se mêler de
se tourner les pouces|se faire du souci|se faire des idées|se prendre la tête|se prendre pour
se rendre à l'évidence|se la couler douce|se tenir à carreau|se foutre de la gueule de
se payer la tête de|s'en laver les mains|s'en mordre les doigts|prendre la tête
prendre … la main dans le sac|prendre ses jambes à son cou|prendre … au dépourvu|prendre un verre
prendre le taureau par les cornes|prendre la porte|mettre les pieds dans le plat
mettre la main à la pâte|mettre de l'eau dans son vin|mettre les voiles
mettre la charrue avant les bœufs|mettre … dans le même sac|mettre le paquet
tomber dans les pommes|tomber à pic|tomber sur|tomber de haut|tomber à l'eau|tomber bien
tomber mal|poser problème|péter les plombs|péter un câble|péter un plomb
coûter les yeux de la tête|coûter un bras|cracher le morceau|vendre la mèche
appeler un chat un chat|donner sa langue au chat|chercher la petite bête|chercher des ennuis
chercher midi à quatorze heures|raconter des salades|raconter n'importe quoi|tourner autour du pot
tourner la page|tourner en rond|tourner mal|brûler les étapes|filer à l'anglaise|passer l'éponge
passer à l'acte|passer à autre chose|passer une nuit blanche|nuit blanche
faire d'une pierre deux coups|faire la sourde oreille|faire le pont|faire l'autruche
faire tourner en bourrique|faire une croix sur|faire gaffe à|faire un carton|faire des bêtises
faire le malin|faire le pitre|faire d'une mouche un éléphant|faire toute une histoire
faire long feu|faire chanter|faire du chantage|faire marcher|faire le tour de|faire le point
faire la part des choses|faire ses preuves|donner du fil à retordre|donner carte blanche
jeter l'éponge|jeter l'argent par les fenêtres|garder la tête froide|garder son sang-froid
garder un secret|perdre les pédales|perdre son sang-froid|perdre la face|perdre le nord
marcher sur des œufs|mener … par le bout du nez|mener … en bateau|mourir de faim|mourir d'envie de
mourir de rire|pleurer toutes les larmes de son corps|pleuvoir des cordes|il pleut des cordes
poser les bases|sauter aux yeux|sauter du coq à l'âne|sauver la face|sauver les meubles
sortir de ses gonds|tenir le coup|tenir debout|tenir la chandelle|tenir la route
tirer les vers du nez|tirer les ficelles|toucher du bois|toucher le fond|traîner les pieds
changer d'avis|changer les idées|se changer les idées|couper les ponts|couper la parole
couper les cheveux en quatre|courir après|courir un risque|briser le cœur|briser la glace
clouer le bec|fermer sa gueule|ferme-la|ta gueule|être à côté de la plaque|être au bout du rouleau
être dans la lune|être dans le pétrin|être dans la merde|être de mauvaise humeur
être de bonne humeur|être aux anges|être mal barré|être sur son trente et un
être tiré par les cheveux|tiré par les cheveux|être à la bourre|être dans de beaux draps
à la bourre|à tout prix|à contrecœur|à la fois|à vrai dire|à quoi bon|à bout portant
à bout de souffle|à bout de nerfs|à l'improviste|à l'insu de|à l'abri de|à tour de rôle
à deux doigts de|à mon avis|à la rigueur|à tort et à travers|à titre de|à peine|au pied du mur
au pied de la lettre|au bout du compte|au jour le jour|au fil de|au détriment de|d'un côté
d'un autre côté|d'un coup|d'autant plus|d'affilée|de mèche|de justesse|de fond en comble
de longue haleine|de quoi je me mêle|du coup|du jour au lendemain|du moins|en cachette|en douce
en chair et en os|en un clin d'œil|en fin de compte|en somme|en vain|en tout et pour tout|en gros
entre la vie et la mort|entre nous|hors de question|hors de prix|mine de rien|mon œil|par la suite
par-dessus le marché|petit à petit|quatre à quatre|quitte à|sens dessus dessous|sain et sauf
sous peu|sur le coup|sur le champ|sur un coup de tête|sur mesure|tant bien que mal|tant qu'à faire
tête-à-tête|tiens donc|tirer un trait sur|tous les deux|tout court|un de ces quatre
vaille que vaille|vider son sac|voir la vie en rose|voir rouge|y compris|y être pour rien
y mettre du sien|mettre son grain de sel|la goutte d'eau qui fait déborder le vase
la cerise sur le gâteau|la fin des haricots|les doigts dans le nez|langue de bois
quand les poules auront des dents|quand on parle du loup|ce n'est pas la mer à boire
ce n'est pas de la tarte|ce n'est pas mon truc|c'est du gâteau|c'est pas vrai
c'est le cadet de mes soucis|c'est dans la poche|c'est reparti|il y a anguille sous roche
il n'y a pas le feu|revenons à nos moutons|ça coule de source|ça craint|ça roule|ça tombe bien
ça me saoule|ça te regarde pas|ça ne te regarde pas|ça ne vous regarde pas|ça n'a pas de sens
arrête ton char|pas question|pas terrible|pas la peine|pas un chat|pas folle la guêpe|peu importe
plus ou moins|d'un œil
`;

export interface ExpressionFr {
  /** As written in the lists, with its gap ("prendre … au sérieux"). */
  pattern: string;
  /** Dictionary form ("prendre au sérieux"). */
  canonical: string;
  level: "A1" | "A2" | "B1" | "B2";
  kind: "structure" | "idiom";
}

function entries(
  list: string,
  level: ExpressionFr["level"],
  kind: ExpressionFr["kind"],
): ExpressionFr[] {
  return list
    .split(/[|\n]/)
    .filter((pattern) => pattern !== "")
    .map((pattern) => ({
      pattern,
      // "ne … que" is how grammars name it; elsewhere the gap is only ours.
      canonical: pattern.startsWith("ne …") ? pattern : pattern.replace(" … ", " "),
      level,
      kind,
    }));
}

export const EXPRESSIONS_FR: readonly ExpressionFr[] = [
  ...entries(STRUCTURES_A1, "A1", "structure"),
  ...entries(STRUCTURES_A2, "A2", "structure"),
  ...entries(STRUCTURES_B1, "B1", "structure"),
  ...entries(IDIOMS_B2, "B2", "idiom"),
];
