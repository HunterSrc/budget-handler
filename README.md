# Budget Family

App web (PWA) per il budget mensile personale, pensata per iPhone. Funziona offline e salva i dati **solo sul dispositivo**. Nessuna build, nessuna dipendenza.

## Provare in locale

```powershell
cd budget-app
python -m http.server 8080
```

Apri `http://localhost:8080` nel browser (meglio con la modalità dispositivo mobile degli strumenti sviluppatore). Il service worker funziona su `localhost`.

## Pubblicare su GitHub Pages

1. Crea un account su <https://github.com> (se non lo hai).
2. Crea un nuovo repository (es. `budget-family`), pubblico, senza README iniziale.
3. Dalla cartella `budget-app`:
   ```powershell
   git init
   git add .
   git commit -m "Prima versione"
   git branch -M main
   git remote add origin https://github.com/TUO-UTENTE/budget-family.git
   git push -u origin main
   ```
4. Sul repository: **Settings → Pages**. In *Build and deployment* scegli **Deploy from a branch**, branch `main`, cartella `/ (root)`, poi **Save**.
5. Dopo uno-due minuti l'app è su `https://TUO-UTENTE.github.io/budget-family/`.

I percorsi sono relativi, quindi funziona anche in un sottopercorso. Nota: il repository pubblico contiene solo il codice, mai i tuoi dati.

### Aggiornare l'app
Dopo una modifica al codice, incrementa `CACHE_VERSION` in `sw.js` (es. `v2`), poi `git add . ; git commit -m "Aggiornamento" ; git push`. Sull'iPhone la nuova versione si attiva alla riapertura successiva dell'app (può servire chiuderla e riaprirla due volte).

## Installare su iPhone

1. Apri l'indirizzo dell'app in **Safari** (deve essere Safari).
2. Tocca **Condividi** (il quadrato con la freccia).
3. Scegli **Aggiungi a Home** e conferma.
4. Apri l'app dall'icona sulla Home. Dopo il primo avvio funziona anche in modalità aereo.

## Backup dei dati

> **Attenzione:** i dati vivono nello storage dell'app sul telefono. Se elimini l'app dalla Home o cancelli i dati dei siti di Safari (Impostazioni → Safari → Avanzate → Dati dei siti web), **li perdi**. Anche cambiare telefono richiede un backup.

Fai un export ogni tanto, ad esempio a fine mese.

### Export su Drive (o File / iCloud)
1. In app vai su **Impostazioni → Esporta backup**.
2. Si apre il menu **Condividi** di iOS con il file JSON.
3. Scegli **Drive** (o **Salva su File** / iCloud Drive).

### Ripristino
**Impostazioni → Importa backup** e seleziona il file JSON salvato.

## File

- `index.html`, `styles.css`, `app.js`: interfaccia
- `store.js`: dati e calcoli (IndexedDB)
- `sw.js`: cache offline
- `manifest.webmanifest`, `icons/`: installazione e icona (rigenerabile con `python icons/gen_icons.py`)
