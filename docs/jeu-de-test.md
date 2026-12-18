# Jeu de test du lot 1 : résultats au 18 décembre 2026

Vingt entreprises françaises connues, rapprochées de leur SIREN par l'API Recherche d'entreprises, puis
vérifiées par la fonction `verifier-entreprise` (sources interrogées le 18/12/2026 vers 18 h 15, heure de Paris).
Le rapprochement nom → SIREN a été fait à la main sur les candidats proposés ; il reste à confirmer
par une lecture humaine, en particulier pour les noms ambigus.

Ont été écartées faute de correspondance certaine dans le registre : Zelros, Golem.ai, Nabla, Doctrine, Pigment, Dust.

| Entreprise | SIREN | Feu | Motif principal |
| --- | --- | --- | --- |
| Akur8 | 841204720 | vert | Comptes 2025 publiés |
| Dydu (Do You Dream Up) | 515374221 | vert | Comptes 2025 publiés |
| Giskard AI | 904773421 | vert | Comptes 2024 publiés |
| LightOn | 821100690 | vert | Comptes 2024 publiés |
| Mindee | 837811256 | vert | Comptes 2025 publiés |
| Agicap | 823248703 | orange | Derniers comptes publiés : 2019 |
| Botify | 519350813 | orange | Derniers comptes publiés : 2016 |
| Contentsquare | 503916033 | orange | Derniers comptes publiés : 2017 |
| Dataiku | 791012081 | orange | Derniers comptes publiés : 2018 |
| Gladia | 909935736 | orange | Comptes non publiés |
| Hiresweet | 823037304 | orange | NAF 78.30Z ; comptes non publiés |
| Hugging Face | 822168043 | orange | Derniers comptes publiés : 2018 |
| Mistral AI | 952418325 | orange | NAF 82.11Z ; comptes non publiés |
| Owkin France | 822393591 | orange | Derniers comptes publiés : 2020 |
| Pennylane | 880265921 | orange | Derniers comptes publiés : 2022 |
| Photoroom | 853059384 | orange | Derniers comptes publiés : 2022 |
| Shift Technology | 791862618 | orange | Comptes non publiés |
| Sinequa | 442599213 | rouge | Unité légale cessée ; radiation publiée au BODACC le 13/02/2026 |
| Vekia SAS | 503225716 | rouge | BODACC : conversion en liquidation judiciaire, annonce du 10/12/2026 |
| Yseop | 433429065 | rouge | BODACC : conversion en liquidation judiciaire, annonce du 30/10/2026 |

Bilan : 5 vert, 12 orange, 3 rouge. Le feu orange domine parce que beaucoup de jeunes entreprises
déclarent leurs comptes confidentiels (article L. 232-25 du code de commerce) : ce n'est pas un signal
de fragilité, d'où l'affichage prévu « comptes non publiés » sans pénalité éditoriale.

Contrôles de sécurité effectués le même jour : le rôle public ne voit qu'une fiche publiée ; la base refuse
la publication d'une fiche rouge ou sans validateur ; les tables `verification`, `bodacc_annonce`, `finances`
et les notes internes sont inaccessibles au rôle public.
