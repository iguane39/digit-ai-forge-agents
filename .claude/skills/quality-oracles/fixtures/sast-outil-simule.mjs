#!/usr/bin/env node
// Outil SIMULÉ pour la recette d'oracle-sast (TF-3022) : joue `semgrep`, `uvx semgrep` et `docker` sans réseau, sans installation
// et sans conteneur réel. Désigné par QO_SAST_SEMGREP, QO_SAST_UVX ou QO_SAST_DOCKER ; jamais utilisé hors du self-test.
// Le mode se lit au premier argument, comme chez oracle-sca :
//   --version                  → exit 0 (l'outil répond)
//   docker image inspect <img> → exit 0, ou 1 quand QO_SIM_IMAGE_ABSENTE=1 (image épinglée absente du poste)
//   docker run … <img> semgrep … <cible> → mode « docker » : constat dont le chemin est celui du montage (/src/app.js)
//   uvx : premier argument « semgrep » → mode « uvx » ; sinon mode « direct » (semgrep du PATH)
//   QO_SIM_ECHEC=direct,uvx    → les modes listés échouent comme la stratégie de contrôle des applications (os error 4551), sans JSON
//   QO_SIM_TRACE=<fichier>     → ajoute une ligne JSON par appel : {mode, argv}
// Sortie normale : un rapport JSON semgrep avec UN constat réel (AES-GCM sans authTagLength), ligne 3 de app.js.
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const mode = argv[0] === 'semgrep' ? 'uvx' : (argv[0] === 'run' || argv[0] === 'image') ? 'docker' : 'direct';
if (process.env.QO_SIM_TRACE) fs.appendFileSync(process.env.QO_SIM_TRACE, JSON.stringify({ mode, argv }) + '\n');
if (argv.includes('--version')) { console.log('outil-simule 0.0'); process.exit(0); }
if (argv[0] === 'image' && argv[1] === 'inspect') process.exit(process.env.QO_SIM_IMAGE_ABSENTE === '1' ? 1 : 0);
if ((process.env.QO_SIM_ECHEC || '').split(',').includes(mode)) { process.stderr.write('error: Le système ne peut pas exécuter le fichier spécifié. (os error 4551)\n'); process.exit(1); }
const cible = argv[argv.length - 1];
const chemin = mode === 'docker' ? '/src/app.js' : path.join(cible, 'app.js');
process.stdout.write(JSON.stringify({ results: [{ check_id: 'rules.javascript.node.crypto.aes-gcm-sans-authtaglength', path: chemin, start: { line: 3 } }] }));
process.exit(1);
