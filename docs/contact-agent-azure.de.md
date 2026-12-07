# Kontakt-Agent: Azure-Infrastruktur und Deployment

Die statische Website bleibt auf GitHub Pages. Eine separate Azure Function App stellt die Chat-API bereit und führt Hintergrundarbeit aus. Cosmos DB ist die führende Ablage für Nachrichten, erfasste Angaben und deren Änderungshistorie. E-Mails an `ivo.arnet@outlook.com` sind zusätzliche Benachrichtigungen, kein Ersatz für die Datenbank.

Diese Anleitung und `infra/main.bicep` legen selbst keine Ressourcen an. Die Befehle unter «Bereitstellen» führen dagegen ein echtes, potenziell kostenpflichtiges Deployment aus.

## Bestätigter Bereitstellungsstand

Am 7. Dezember 2026 wurde die Infrastruktur auf ausdrücklichen Auftrag in der privaten Subscription des Projektverantwortlichen in `rg-cus-heretohelp-website-001` bereitgestellt. Azure meldete das Deployment `contact-infrastructure` als erfolgreich. Verwendet werden Flex Consumption in Switzerland North mit Node.js 24, 512 MB, maximal einer Instanz und ohne Always Ready sowie Cosmos DB Free Tier mit 400 RU/s. Lokale Cosmos-Kontoschlüssel sind deaktiviert; der Datenzugriff erfolgt über Managed Identity beziehungsweise die Operatorrolle.

Anschliessend wurde auch das Backendpaket bereitgestellt. Azure hat die HTTP-Funktion `contact`, den Queue-Worker `contactWorker` und den Wiederherstellungslauf `recoverContactWork` indexiert. Der Live-Endpunkt `/api/contact/config` antwortet mit HTTP 200, `Cache-Control: no-store`, dem erlaubten Origin `https://hereto.help` und `available: false`. Die öffentliche GitHub-Actions-Variable `CONTACT_API_URL` ist vorbereitet; die Website bleibt auf GitHub Pages.

Vor dem Live-Test wurden OpenAI-Schlüssel und Modell direkt in Azure konfiguriert; die Prüfung bestätigte nur, dass beide Werte vorhanden sind, ohne den Schlüssel auszugeben. Die vom Betreiber ausdrücklich bestätigten öffentlichen Angaben stehen auf der deutschen und englischen Transparenzseite. Die Weiterleitungsadresse wird dort nicht veröffentlicht. Die Website wird zunächst mit `CONTACT_ENABLED=false` bereitgestellt. Erst nach Kontrolle der veröffentlichten Betreiberangaben folgen Aktivierung und Live-Dialogtest; bis dahin bleiben öffentliche Chat-Anfragen gesperrt.

Nach ausdrücklicher Freigabe wurde PR #17 gemergt und die GitHub-Pages-Veröffentlichung erfolgreich abgeschlossen. Beide öffentlichen Transparenzseiten wurden vor der Aktivierung kontrolliert. Der Live-Test fand einen Fehler beim erstmaligen Anlegen von Cosmos-Quotenzählern: Der SDK-Leseaufruf liefert für fehlende Einträge ein leeres `resource`, keine 404-Exception. Die Korrektur und Regressionstests sind im Folge-PR #18 dokumentiert und auf dem Backend bereitgestellt.

Der aktivierte Chat wurde mit ausschliesslich synthetischen Daten geprüft: echte OpenAI-Antworten, automatische Lead-Erfassung, wiederholte Übertragung ohne doppelte Nachrichten, Abschicken und spätere Ergänzungen unter derselben ID. Cosmos enthält den vollständigen Dialog und die Änderungshistorie mit 90 Tagen Lead-TTL; der E-Mail-Dienst hat den vollständigen englischen Testdialog einschliesslich Ergänzung angenommen. Dies bestätigt die Providerannahme, nicht den Eingang oder das Lesen im Zielpostfach. Im öffentlichen Browser wurden Deutsch/Englisch, Desktop/Mobil, Reload und das Schliessen des Tabs bei noch ausstehender Serverbestätigung geprüft. Nach dem erneuten Öffnen waren Nachricht und KI-Antwort unter derselben Anfragenummer vorhanden.

## Enthaltene Infrastruktur

| Ressource                                                    | Aufgabe                                                        | Voreinstellung                                                              |
| ------------------------------------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Function App, Node.js 24 / Functions v4                      | HTTP-API, Queue-Worker und Wiederherstellungslauf              | Linux Flex Consumption FC1, 512 MB, maximal eine Instanz, kein Always Ready |
| Optionaler klassischer Consumption-Plan                      | Windows-Variante derselben API                                 | `hostingPlan=consumption`, Y1-Quote erforderlich                            |
| Optionaler App-Service-Plan                                  | Dieselbe Function App mit Always On                            | `hostingPlan=basic`, kostenpflichtiges B1                                   |
| Cosmos DB for NoSQL                                          | Vollständige Dialoge, Lead-Daten, Änderungen und Versandstände | Free Tier, eine Region, 400 RU/s gemeinsam, Konto-Limit 1’000 RU/s          |
| Storage Account                                              | Functions-Betrieb, Codeablage und Arbeitswarteschlange         | Standard LRS, keine öffentlichen Blobs                                      |
| Azure Email Communication Service und Communication Services | Weiterleitung der Dialogstände                                 | Azure-verwaltete Absenderdomain, Engagement-Tracking aus                    |
| Managed Identity                                             | Datenzugriff der Function App                                  | Cosmos Data Contributor; Cosmos-Konto-Schlüssel deaktiviert                 |
| Optionaler Operatorzugang                                    | Lesen/Exportieren im Data Explorer                             | Cosmos Data Reader für die angegebene Entra-Objekt-ID                       |

Ein separater Worker-Prozess oder WebJob auf einem kostenlosen App Service F1 wird bewusst nicht verwendet. Die Hintergrundaufgaben sind Queue- und Timer-Functions. Bei `basic` läuft dieselbe Function App in einem dedizierten App-Service-Plan; «Always On» wird aktiviert. Ein Wechsel des Hostingplans an einer bestehenden App ist kein beiläufiges Update: für einen Planwechsel zuerst eine getrennte Umgebung bereitstellen und die Migration planen.

## Kosten und Region

Cosmos Free Tier umfasst laut Microsoft 1’000 RU/s und 25 GB für die Lebensdauer des Kontos. Es gilt für ein Konto je Subscription, muss bei Erstellung aktiviert werden und ist nicht der Serverless-Tarif. Die Vorlage erstellt absichtlich kein kostenpflichtiges Ersatzkonto, falls der Free Tier bereits belegt ist. Über 25 GB können trotzdem Speicherkosten entstehen; das Durchsatzlimit ist keine Speicher- oder Gesamtkostensperre. [Microsoft: Cosmos Free Tier](https://learn.microsoft.com/en-us/azure/cosmos-db/free-tier)

Flex Consumption hat im On-demand-Tarif ein monatliches Freikontingent von 250’000 Ausführungen und 100’000 GB-Sekunden pro Subscription. Die Vorlage setzt keine Always-Ready-Instanzen und begrenzt die Skalierung auf eine Instanz mit 512 MB. Der klassische Consumption-Tarif hat ein anderes Freikontingent. Storage, Netzwerk, E-Mail und die bestehende OpenAI API können zusätzlich Kosten verursachen. B1 ist ein bezahlter Plan. Ein Azure-Budget warnt, stoppt Ausgaben aber nicht automatisch. [Functions-Preise](https://azure.microsoft.com/en-gb/pricing/details/functions/), [ACS-E-Mail-Preise](https://azure.microsoft.com/en-us/pricing/details/communication-services/)

Standardregion für Datenbank, Storage und Functions ist `switzerlandnorth`. Prüfe vor dem Deployment die regionale Verfügbarkeit und Quote des gewählten Plans. Eine verfügbare Region garantiert keine Subscription-Quote: Beim ersten privaten Deployment war die Y1-Quote null. Deshalb wurde Flex Consumption in derselben Schweizer Region ergänzt, ohne Always Ready oder Wechsel zu B1. Für Y1 muss gegebenenfalls eine Quote beantragt werden. E-Mail-Daten liegen separat in der ACS-Geografie `Europe`; OpenAI-Verarbeitung ist durch die Konfiguration deines bestehenden OpenAI-Projekts bestimmt. Die Vorlage verspricht keine ausschliessliche Datenverarbeitung in der Schweiz. [Microsoft: App-Service-Quoten](https://learn.microsoft.com/en-us/troubleshoot/azure/app-service/troubleshoot-non-zone-redundant-quota-requests)

## Voraussetzungen

- Eine eigene Azure-Subscription mit freiem Cosmos-Free-Tier-Platz; kein Arbeits-/Firmenabonnement ohne entsprechende Berechtigung verwenden.
- Berechtigung zum Anlegen der Ressourcen und Cosmos-Datenrollenzuweisungen.
- Azure CLI mit Bicep und PowerShell 7. Azure Cloud Shell im PowerShell-Modus ist ebenfalls möglich; das Repository muss dort vorliegen.
- Für die Anwendung später: Node.js 24, bestehender OpenAI-API-Schlüssel und ein in deinem Projekt verfügbares Modell mit Responses API und Structured Outputs. Die Infrastruktur erstellt oder kauft kein OpenAI-Modell.

## 1. Anmelden und Parameter vorbereiten

Im Repository-Hauptverzeichnis:

```powershell
az login
az account set --subscription '<DEINE-STARTUP-SUBSCRIPTION-ID>'
az account show --query '{Name:name,Id:id}' --output table
az bicep install

$contactResourceGroup = 'rg-hereto-contact'
$contactRegion = 'switzerlandnorth'
$env:CONTACT_OPERATOR_OBJECT_ID = az ad signed-in-user show --query id --output tsv

# Einmal erzeugen und sicher aufbewahren; bei weiteren Deployments wiederverwenden.
$contactRandomBytes = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Fill($contactRandomBytes)
$env:CONTACT_RATE_SECRET = [Convert]::ToHexString($contactRandomBytes).ToLowerInvariant()
```

`infra/main.example.bicepparam` enthält als Empfänger dein genanntes Outlook-Postfach. Es bezieht OpenAI-Schlüssel und Modell aus Umgebungsvariablen; ohne diese Werte lässt sich die Infrastruktur trotzdem zunächst mit ausgeschaltetem Chat erstellen. Ein privates `infra/main.local.bicepparam` kann abweichende Werte enthalten und ist von Git ausgeschlossen. Den Schlüssel nicht als Befehlstext, Commit oder Chatnachricht hinterlegen. Bestehende Secret-Verwaltung oder eine geschützte lokale Umgebungsvariable verwenden.

Die zulässigen Website-Ursprünge sind vollständig anzugeben, beispielsweise `https://hereto.help`, ohne Pfad und abschliessenden Slash. Keine Wildcard und kein beliebiges Echo des Browser-Origin-Headers verwenden.

## 2. Lokal prüfen und Änderungen anzeigen

```powershell
az bicep build --file infra/main.bicep --outfile tmp/contact-infrastructure.json

# Eine Ressourcengruppe ist für das gruppenbezogene What-if erforderlich.
az group create --name $contactResourceGroup --location $contactRegion
az deployment group what-if --resource-group $contactResourceGroup --template-file infra/main.bicep --parameters infra/main.example.bicepparam
```

Kontrolliere im What-if vor allem Free Tier, eine Region, 400 RU/s und FC1 ohne Always Ready statt eines bezahlten B1-Plans. `contactEnabled` bleibt zunächst `false`. Verwende bei weiteren Deployments denselben Präfix, dieselbe Ressourcengruppe und das aufbewahrte Rate-Secret. Ein anderer Präfix erzeugt weitere Ressourcen.

## 3. Infrastruktur bereitstellen

Erst nach Prüfung des What-if:

```powershell
az deployment group create --name contact-infrastructure --resource-group $contactResourceGroup --template-file infra/main.bicep --parameters infra/main.example.bicepparam

$contactOutputs = az deployment group show --name contact-infrastructure --resource-group $contactResourceGroup --query properties.outputs --output json | ConvertFrom-Json
$contactAppName = $contactOutputs.functionAppName.value
$contactApiUrl = $contactOutputs.contactApiUrl.value
$contactOutputs | Select-Object functionAppName, contactApiUrl, cosmosAccountName, senderEmail
```

Die Outputs enthalten keine Schlüssel oder Verbindungszeichenfolgen. Zu diesem Zeitpunkt ist nur Infrastruktur vorhanden; es ist noch kein aktiver KI-Chat bereitgestellt. Rollen und E-Mail-Domain können nach dem Deployment etwas Zeit benötigen, bis sie verwendbar sind. Prüfe die Domain im Azure-Portal und die erlaubten E-Mail-Versandquoten. Mit der Azure-verwalteten Domain sind keine Änderungen an deinen öffentlichen DNS-Einträgen erforderlich.

Für B1 eine eigene private Parameterdatei mit `param hostingPlan = 'basic'` verwenden und erneut What-if prüfen. Es gibt keinen automatischen Wechsel in den bezahlten Tarif.

## 4. Anwendung separat deployen

Dieser Schritt ist zusätzlich zum Infrastruktur-Deployment nötig. Lokal oder in einer Build-Pipeline:

```powershell
npm ci
npm ci --prefix api
npm run build --prefix api
npm run lint
npm test
npm run build

# Nur Laufzeitdateien in das Paket kopieren, keine lokalen Settings oder Secrets.
New-Item -ItemType Directory -Force -Path tmp/contact-package | Out-Null
Copy-Item -LiteralPath api/package.json,api/package-lock.json,api/host.json -Destination tmp/contact-package
Copy-Item -LiteralPath api/dist -Destination tmp/contact-package -Recurse -Force
npm ci --omit=dev --prefix tmp/contact-package
Compress-Archive -Path tmp/contact-package/* -DestinationPath tmp/released-package.zip -Force
az functionapp deployment source config-zip --resource-group $contactResourceGroup --name $contactAppName --src tmp/released-package.zip
```

Nach dem Build enthält `dist/` auch die gemeinsam verwendeten Inhaltstexte und Typen an den vom kompilierten Code erwarteten Pfaden. Nicht nur `api/src` hochladen. Flex verwendet einen privaten Blob-Container für Deploymentpakete und `functionAppConfig` für Node.js 24. Die Windows-Varianten verwenden Azure Files und die klassischen Laufzeiteinstellungen. Beim erneuten Infrastrukturdeployment denselben Plan beibehalten. Wenn die Deployment-Methode in deiner Subscription durch Richtlinien blockiert ist, verwende den dort vorgesehenen Entra-authentifizierten Deploymentweg; FTP oder Basic Publishing nicht zur Umgehung aktivieren.

## 5. Secrets, Test und Aktivierung

Im Azure-Portal unter der Function App die Anwendungsumgebungsvariablen konfigurieren:

- `OPENAI_API_KEY`: dein bestehender API-Schlüssel, ausschliesslich serverseitig.
- `OPENAI_MODEL`: ein freigeschaltetes Modell mit Structured Outputs in der Responses API.
- Die Vorlage setzt Cosmos-Endpunkt, Queue-Verbindung, Absender, Empfänger und Rate-Secret. Diese Werte nicht ins Frontend übernehmen.
- `CONTACT_ENABLED` vorerst auf `false` belassen. Die API meldet dann ausdrücklich `available: false`.

Zum kontrollierten Testen die API auf eine Testumgebung oder vorübergehend auf einen ausschliesslich lokalen, ausdrücklich freigegebenen Origin beschränken. Erst dann `CONTACT_ENABLED=true` setzen und mit erfundenen Daten prüfen:

1. Ohne Pflichtangaben darf «Anfrage abschicken» noch nicht erscheinen.
2. Interesse, Name und eine Testadresse eingeben; der Lead muss ohne Abschicken entstehen.
3. Browser nach einer bestätigten Nachricht schliessen; Verarbeitung und Versand müssen weiterlaufen.
4. Absenden und danach weiterchatten: Neue Nachrichten und KI-Antworten müssen unter derselben Anfrage gespeichert und weitergeleitet werden, auch nach Reload. Den Sende-Pfeil im Eingabefeld, Enter/Umschalt+Enter und die beschrifteten farbigen Statusanzeigen prüfen.
5. Einen unterbrochenen Versand simulieren und Wiederholung sowie den unveränderten Dialog prüfen.
6. Empfänger, Spamordner und die vollständige, zeitlich sortierte E-Mail prüfen. Der Providerstatus «Succeeded» ist keine Lesebestätigung des Postfachs.

Im GitHub-Repository unter Settings → Secrets and variables → Actions → Variables die Variable `CONTACT_API_URL` auf den Output `contactApiUrl` setzen. Der Website-Workflow übernimmt sie als `VITE_CONTACT_API_URL`. Danach die Website neu bauen und deployen. Diese URL ist öffentlich; sie ist kein Secret. Ohne diesen Wert bleibt der produktive Kontaktchat deaktiviert. Die Website muss vor Aktivierung die tatsächlichen Betreiberangaben und die abgestimmten Datenschutzinformationen enthalten.

## Speicherung, Wiederaufnahme und Ausfälle

- Jede Besuchernachricht wird mit einer stabilen ID zunächst in Cosmos DB gespeichert. HTTP bestätigt erst die Speicherung. Wiederholungen mit derselben ID erzeugen keinen zweiten Eintrag.
- KI-Verarbeitung und Weiterleitung laufen über Queue und Timer weiter, wenn der Browser bereits geschlossen ist. Der Timer repariert auch das Zeitfenster «Daten gespeichert, Queue nicht erreichbar» und liegen gebliebene Jobs.
- Nach Interesse, Name und gültiger E-Mail-Adresse wird derselbe Datensatz automatisch zum Lead. Ein explizites Abschicken ist jederzeit danach möglich. Es erzwingt einen zeitnahen Versandstand und lässt den Chat offen. Weitere Nachrichten und KI-Antworten werden derselben Anfrage angehängt und als Ergänzung weitergeleitet.
- Vollständige Anfragen werden automatisch nach kurzer Wartezeit weitergeleitet; zusätzliche Nachrichten werden zu Updates gebündelt. Unvollständige Gespräche werden nach zehn Minuten ebenfalls weitergeleitet. Niemand muss den Browser offen lassen.
- E-Mails können bei einem Absturz nach Providerannahme doppelt eintreffen. Dialog-ID und Versionsstand machen dies erkennbar. Neuere Nachrichten werden durch die Bestätigung eines älteren Versandstands nicht als versandt markiert.
- Cosmos ist die führende Ablage. Über die optionale Operator-Rolle lässt sich der Datensatz im Data Explorer lesen. Beispiel: `SELECT * FROM c WHERE c.kind = 'conversation' AND c.id = '<DIALOG-ID>'`. `messages` enthält den vollständigen Verlauf, `audit` die Änderungen der erfassten Angaben.
- Vorgesehen sind sieben Tage für unvollständige Gespräche und 90 Tage für Leads, jeweils ab letzter Speicheränderung. Vor Inbetriebnahme auf die gewünschte Aufbewahrung abstimmen. Änderungen an den Fristen erfolgen in `api/src/core.ts`, anschliessend API neu deployen. Cosmos TTL löscht die Datensätze nach Ablauf; eine E-Mail-Kopie wird dadurch nicht gelöscht.
- Auf dem Gerät werden ausstehende Nachrichten und der Chat-Zugang in IndexedDB gehalten und beim erneuten Öffnen übertragen. Nach sieben Tagen ohne lokale Nutzung wird dieser Zustand beim nächsten Öffnen verworfen. Der Button zum Entfernen des lokalen Zugangs löscht keine bereits gespeicherten Serverdaten.

Keine Webanwendung kann garantieren, dass noch nicht übertragene Eingaben bei Stromausfall, gelöschtem Browserspeicher oder dauerhaft fehlender Verbindung jemals beim Server ankommen. Die Oberfläche unterscheidet deshalb lokale Sicherung, Serverbestätigung und Versandannahme. `keepalive` und Sichtbarkeitswechsel sind zusätzliche Hilfen; sie ersetzen nicht die laufende Speicherung.

## Betrieb

### Abgeschickte Gespräche und Zustellbarkeit

Auf erneuten Wunsch des Betreibers bleibt das Gespräch nach dem Abschicken offen. Dies ersetzt die zwischenzeitliche Sperre aus PR #18. Die ursprüngliche Anfragenummer und der erste Abschickzeitpunkt bleiben erhalten. Alle weiteren Nachrichten, KI-Antworten und Änderungen werden am bestehenden Datensatz ergänzt und erneut weitergeleitet. Wiederholungen bleiben idempotent. Der Sende-Pfeil befindet sich im Eingabefeld; Farben werden immer durch Text und Symbole ergänzt. Grün bestätigt serverseitige Speicherung beziehungsweise Providerannahme und ist keine Lese- oder Inbox-Bestätigung.

Für den verwendeten Azure-verwalteten Absender meldet Azure SPF, DKIM und DMARC als verifiziert. Trotzdem wurde eine Testnachricht laut Betreiber in Outlook als Spam eingeordnet. Ohne Nachrichtenheader ist die konkrete Filterursache nicht bestätigt. Als unmittelbare Massnahme die Nachricht als «Kein Junk» markieren und ihren konkreten Absender in Outlook zu den sicheren Absendern hinzufügen. Eine eigene verifizierte Absenderdomain kann separat eingerichtet werden; sie benötigt passende DNS-Einträge und garantiert keine Inbox-Platzierung. Keine Absenderadresse der eigenen Domain einsetzen, bevor sie für ACS verifiziert ist. [Outlook: fälschlich als Junk eingestufte Nachrichten](https://support.microsoft.com/en-gb/outlook/mail-goes-to-the-junk-folder-by-mistake), [ACS: Domains und Absenderauthentifizierung](https://learn.microsoft.com/en-us/azure/communication-services/concepts/email/email-domain-and-sender-authentication)

Keine echten Dialoge oder API-Schlüssel in Logs schreiben. Die Warteschlange `contact-work-poison`, fehlerhafte Functions-Ausführungen, Cosmos-Speicher und E-Mail-Quoten überwachen. Providerfehler bleiben erneut verarbeitbar; bei längerem Ausfall Daten im Data Explorer prüfen und die Ursache beheben. Eine Kopie der vollständigen Historie lässt sich dort exportieren. Datenbank-Backups, Wiederherstellung und Zugriffsschutz müssen im tatsächlichen Azure-Betrieb überprüft werden.

Der Code begrenzt Gesprächsgrössen, Chat-Neuanlagen und globale KI-Aufrufe (200 pro UTC-Tag). Das ist eine technische Begrenzung, kein garantierter Euro-/Franken-Kostenrahmen. Das OpenAI-Projekt sollte einen eigenen beschränkten API-Schlüssel und passende Budgetwarnungen verwenden. API-Zugriffstoken stehen nie in URL-Parametern.

## Lokaler Test ohne Azure, OpenAI oder E-Mail

```powershell
npm ci --prefix api
npm run dev --prefix api
# In einem zweiten Terminal:
npm run dev
```

Der ausdrücklich markierte lokale Testchat verwendet SQLite unter `tmp/contact-demo`, regelbasierte Testantworten und lokale HTML- und Textdateien statt Versand. Er wird nur an `127.0.0.1` gebunden und ist keine produktive KI-Demo. Verwende ausschliesslich synthetische Namen und `.test`-Adressen.

## Technische Quellen

- [Functions-Infrastruktur mit Bicep](https://learn.microsoft.com/en-us/azure/azure-functions/functions-infrastructure-as-code)
- [Node.js-Versionen in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-reference-node)
- [Queue-Trigger und Wiederholungen](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-queue-trigger)
- [Cosmos DB Free Tier](https://learn.microsoft.com/en-us/azure/cosmos-db/free-tier)
- [ACS-E-Mail-Domain als Bicep-Ressource](https://learn.microsoft.com/en-us/azure/templates/microsoft.communication/2023-03-31/emailservices/domains)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [Browsergrenzen bei Deferred Fetch / keepalive](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Deferred_Fetch)

## E-Mail-Vorlage

`api/src/email-template.ts` erstellt HTML und eine gleichwertige Textfassung für jede Benachrichtigung. Texte liegen in `api/src/email-template-copy.json` (Deutsch/Englisch); die Sprache folgt dem Dialog. Der Versand in `api/src/mailer.ts` übergibt beide Fassungen an Azure Communication Services.

Die Vorlage zeigt Kontaktdaten, Status, weitere Angaben, den vollständigen chronologischen Dialog und den Verlauf der erfassten Angaben. Interne Referenz und Versionsstand stehen im Fussbereich. Zeitangaben werden in Europe/Zurich dargestellt. Die bestehende Antwortadresse bleibt erhalten.

Inline-Styles, Tabellen und Systemschriften dienen der E-Mail-Darstellung. Es werden keine externen Bilder, Webfonts, Trackingelemente oder Skripte geladen. Alle dynamischen Inhalte werden HTML-escaped und nicht als Links oder HTML interpretiert. Die Darstellung im Browser ersetzt keinen Test in einem konkreten Mailprogramm.

Für eine lokale Vorschau `npm run dev --prefix api` starten, den lokalen Chat mit synthetischen Angaben verwenden und `tmp/contact-demo/<Dialog-ID>.html` beziehungsweise `.txt` öffnen. Dabei werden keine E-Mails versandt. Für die produktive Aktivierung ist ein erneutes Backend-Deployment nötig; das vollständige kompilierte Verzeichnis samt JSON-Dateien aus `api/dist` muss im Deployment-Paket enthalten sein.

Eine reproduzierbare Vorschau ohne laufenden Chat erzeugst du mit:

```powershell
npm run build --prefix api
node scripts/preview-contact-email.mjs
```

Die ausschliesslich synthetischen Beispiele liegen danach unter `tmp/contact-email-preview/de.html` und `en.html`, jeweils mit `.txt`-Alternative. Das Skript versendet nichts. Die Dialogtexte bleiben beim Sprachwechsel unverändert; die Vorlagenbeschriftungen wechseln die Sprache.
