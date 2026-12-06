# blue energy · dashboard web

Next.js 15 + Supabase. Pilotage des commandes (tous canaux), livreurs, clients, parc de bouteilles, dépôts et stock, **vendeurs et points de vente**, ventes scannées et synchronisation, réclamations et caisse. Les écrans se mettent à jour en temps réel.

## Lancer

Prérequis : Node.js 18.18 ou plus récent, et la base Supabase créée (voir `../supabase/README.md`).

```bash
cd dashboard
npm install
npm run dev        # http://localhost:3000
```

Le fichier `.env.local` contient déjà l'adresse du projet et la clé publique :

```
NEXT_PUBLIC_SUPABASE_URL=https://igishvuawizdccavbtwx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

La clé publique peut être exposée : la sécurité est assurée par les règles par rôle de la base. Ne mettez jamais la clé secrète (service_role) dans ce projet.

## Mettre en ligne

Sur Vercel (ou tout hébergeur Next.js) : importer le dossier, ajouter les deux variables ci-dessus, déployer. Ajouter ensuite l'adresse du site dans Supabase → Authentication → URL Configuration.

## Accès

Connexion par email et mot de passe, réservée aux rôles administrateur, dispatch, agent d'appel et comptable. La réconciliation de caisse est réservée au comptable et à l'administrateur.

## Écrans

| Menu | Contenu |
|---|---|
| Aperçu | indicateurs du jour, file d'attente, ventes scannées en direct, points de vente à surveiller |
| Commandes et affectation | file par statut (dont **Annulées** par le client), **type de commande** (livraison ou achat au point de vente, gaz ou matériel à remplacer), onglet **Retraits** pour les achats (pas de livreur : le vendeur du site prépare puis remet la commande), affectation d'un livreur en un clic, **rattachement à un point de vente** (le vendeur du site la voit et est prévenu à chaque étape), saisie d'un appel ou d'un message WhatsApp (refusée si le numéro est celui d'un livreur ou d'un vendeur), historique des statuts. Une livraison est clôturée quand le client scanne sa bouteille |
| Livreurs | comptes, courses du jour, pesées, délai moyen, espèces à remettre |
| Clients | fiche unique par numéro, adresses et repères, bouteilles détenues, recharge prédite |
| Parc de bouteilles | statut, requalification, non revenues > 90 j, blocage d'une bouteille ou d'un lot, historique des mouvements |
| Dépôts et stock | stock par site, **horaires réglés par le vendeur** et statut Ouvert / Fermé déduit des heures (heure de Conakry), fermeture exceptionnelle, réassorts, demandes des vendeurs, prix homologués |
| Vendeurs et points de vente | stock, matériel, ventes du jour, synchronisation de chaque vendeur ; fiche vendeur ; ventes scannées (en ligne, hors ligne, anomalies) |
| Messages et réclamations | signalements, urgences fuite, **bouteille non conforme** (le client a scanné une autre bouteille que celle de sa commande : le dispatch le rappelle), discussions clients |
| Paiements et caisse | encaissements par moyen, consignes à part, réconciliation des espèces |

## Un numéro = une seule catégorie

Un numéro de téléphone ne peut être que client, livreur ou vendeur (ou personnel du dashboard). À la création d'un compte, un numéro déjà pris est refusé avec le nom et la catégorie du compte existant ; l'administrateur peut alors **passer ce compte dans la nouvelle catégorie** au lieu d'en créer un second. L'aperçu affiche une alerte si la vue `v_phone_conflicts` n'est pas vide (elle doit toujours l'être).

## Version de la base

Le dashboard attend la base à jour jusqu'à `20261208000003_refill_history.sql` (voir `../supabase/README.md`), ou `installation_complete.sql`, qui peut être rejoué sans risque. Il reste utilisable avec une base plus ancienne, mais les achats et le matériel ne s'enregistrent qu'après cette mise à jour.
"# Blue-energy-Dashboard" 
