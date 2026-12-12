import type { Html } from "@effect/ui/html";
import { Brand } from "../frame/Brand.ts";
import { Contact } from "./Contact.ts";

export const DatenschutzPage = <M>(h: Html.H<M>) =>
  h.article.class("sheet legal").children(
    Brand(h),
    h.h1("Datenschutz"),
    h.p("Stand: Dezember 2026"),

    h.h2("Wer verantwortlich ist"),
    Contact(h),

    h.h2("Wenn Sie eine Seite aufrufen"),
    h.p(
      "Ihr Browser übermittelt Ihre IP-Adresse, die aufgerufene Adresse und seine Kennung (User-Agent). Ohne diese Daten kann der Server die Seite nicht ausliefern. Er führt kein Protokoll der Zugriffe.",
    ),
    h.p(
      "Tritt ein Fehler auf, können diese Daten mit Datum und Uhrzeit in einer Fehlermeldung des Servers stehen. Scheitert der Versand einer Mail, kann die Meldung die E-Mail-Adresse enthalten. Ich nutze die Meldungen nur zur Fehlersuche und für die Sicherheit des Servers. Eine feste Frist gibt es nicht. Neue Meldungen des Webservers überschreiben die ältesten, zurzeit nach etwa drei Wochen. Die Meldungen von Klassenzeit selbst, etwa zum Mailversand, werden gelöscht, wenn eine neue Version eingerichtet wird.",
    ),
    h.p(
      "Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Mein berechtigtes Interesse ist, die Seite sicher und fehlerfrei auszuliefern.",
    ),

    h.h2("Wenn Sie ein Konto anlegen"),
    h.p(
      "Ich speichere Ihre E-Mail-Adresse, einen Hash Ihres Passworts und den Zeitpunkt, zu dem das Konto entstanden ist. Das Passwort selbst speichere ich nicht. Ohne E-Mail-Adresse und Passwort gibt es kein Konto.",
    ),
    h.p(
      "Wenn Sie sich registrieren oder für Ihr Konto ein neues Passwort anfordern, bekommen Sie einen Link per Mail. Dazu speichere ich die E-Mail-Adresse und einen Hash des Links. Der Link gilt höchstens eine Stunde. Der Eintrag wird gelöscht, wenn Sie ein Passwort festlegen, sonst nach Ablauf, sobald der Server den nächsten Link verschickt.",
    ),
    h.p(
      "Das Konto und seine Daten bleiben, bis Sie mich per E-Mail bitten, es zu löschen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO: Ich brauche die Daten, um Ihnen das Konto bereitzustellen.",
    ),
    h.p(
      "Haben Sie eine Mail von Klassenzeit bekommen, ohne sie angefordert zu haben? Dann hat jemand anderes Ihre E-Mail-Adresse eingegeben. Ein Konto entsteht erst, wenn jemand den Link öffnet und ein Passwort festlegt.",
    ),

    h.h2("Wenn Sie angemeldet sind"),
    h.p(
      "Nach der Anmeldung setzt die Seite das Cookie „__Host-session“. Es ist das einzige Cookie der Seite und enthält eine zufällige Zeichenfolge, an der der Server Ihre Anmeldung erkennt. Der Server speichert davon einen Hash. Die Anmeldung gilt höchstens 30 Tage. Sie endet früher, wenn Sie sich abmelden oder ein neues Passwort festlegen. Abgelaufene Einträge löscht der Server, sobald sich wieder jemand anmeldet.",
    ),
    h.p(
      "Das Cookie ist für die Anmeldung unbedingt erforderlich und braucht deshalb keine Einwilligung (§ 25 Abs. 2 Nr. 2 TDDDG). Rechtsgrundlage für die Verarbeitung ist Art. 6 Abs. 1 lit. b DSGVO.",
    ),

    h.h2("Wenn Sie für eine Schule planen"),
    h.p(
      "Ich kann Ihr Konto einer Schule zuordnen. Dann speichere ich, für welche Schule Sie planen, und sehe dort Ihre E-Mail-Adresse. Andere Planende sehen weder Ihre Adresse noch Ihre Zuordnung. Die Zuordnung bleibt, bis ich sie entferne oder das Konto oder die Schule gelöscht wird. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b DSGVO: Ohne die Zuordnung kann ich Ihnen die Schule nicht zeigen.",
    ),

    h.h2("Was Planende über Lehrkräfte eintragen"),
    h.p(
      "Für einen Stundenplan tragen Planende Name, Kürzel, Deputat und Fächer der Lehrkräfte ein, wann sie nicht da sind und welche Klasse sie leiten. Einen Grund für ein Deputat oder eine Abwesenheit fragt Klassenzeit nicht ab. Diese Angaben sehen die Planenden der Schule und ich. Sie bleiben, bis jemand sie oder die Schule löscht. Klassenzeit ist noch in der Erprobung. Bitte nehmen Sie deshalb erfundene Namen und Kürzel.",
    ),

    h.h2("Wenn Sie Feedback geben"),
    h.p(
      "Planende können mir schreiben oder aufsprechen, was an Klassenzeit nicht passt. Ich speichere den Text, die Aufnahme, Ihr Konto, die Schule, den Zeitpunkt und welche Seite offen war. Nur ich kann das lesen und anhören. Das Mikrofon ist nur an, solange Sie eine Aufnahme machen. Ihr Browser fragt vorher um Erlaubnis. Beim Server kommt die Aufnahme erst an, wenn Sie sie abschicken. Bitte nennen Sie darin keine Namen von Kindern oder Lehrkräften.",
    ),
    h.p(
      "Ich nutze das Feedback nur, um Klassenzeit zu verbessern. Ich lösche es, wenn ich es ausgewertet habe, spätestens mit Ihrem Konto oder der Schule. Auf Wunsch lösche ich es früher. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Mein berechtigtes Interesse ist, zu erfahren, was Schulen brauchen. Feedback ist freiwillig.",
    ),

    h.h2("Schutz vor Missbrauch"),
    h.p(
      "Damit niemand Passwörter durchprobiert oder massenhaft Mails auslöst, zählt der Server Anmeldeversuche und angeforderte Mails. Dazu speichert er die IP-Adresse, bei IPv6 nur die ersten 64 Bit, und die eingegebene E-Mail-Adresse, auch wenn es zu ihr kein Konto gibt. Nach einem Tag werden diese Einträge nicht mehr gebraucht. Der Server löscht sie beim nächsten gezählten Versuch.",
    ),
    h.p(
      "Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Mein berechtigtes Interesse ist, die Konten und den Mailversand zu schützen.",
    ),

    h.h2("Sicherungskopien"),
    h.p(
      "Jede Nacht wird die ganze Datenbank gesichert, also Konten, Schulen mit allem, was für sie eingetragen ist, Feedback, Links, Anmeldungen und die Einträge zum Schutz vor Missbrauch. Die Kopien außerhalb des Servers sind verschlüsselt. Einzelne Kopien bleiben bis zu zwölf Monate. So lange können auch gelöschte Daten noch darin stehen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO. Mein berechtigtes Interesse ist, die Daten nach einem Ausfall wiederherstellen zu können.",
    ),

    h.h2("Wer außer mir Daten bekommt"),
    h.p("Diese Dienstleister verarbeiten Daten in meinem Auftrag (Art. 28 DSGVO):"),
    h.ul(
      h.li(
        "Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen. Der Server steht in einem Rechenzentrum von Hetzner in Deutschland. Auch die Sicherungskopien liegen bei Hetzner, in der EU.",
      ),
      h.li(
        "Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107, USA. Alle Anfragen an die Seite laufen über das Netz von Cloudflare, das den Server vor Angriffen schützt. Cloudflare verarbeitet dabei Ihre IP-Adresse und alles, was Sie an die Seite senden und von ihr bekommen. Scheitert eine Verbindung, kann Ihr Browser einen Fehlerbericht an Cloudflare senden. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO, mein berechtigtes Interesse ist der Schutz des Servers. Cloudflare ist nach dem EU-US Data Privacy Framework zertifiziert, die Übermittlung in die USA stützt sich auf Art. 45 DSGVO.",
      ),
      h.li(
        "Plus Five Five, Inc. (Resend), 2261 Market Street #5039, San Francisco, CA 94114, USA. Resend verschickt die Mails mit den Links. Resend speichert Ihre E-Mail-Adresse und die Mail in den USA, nach eigenen Angaben 30 Tage lang. Die Übermittlung stützt sich auf die Standardvertragsklauseln der EU (Art. 46 Abs. 2 lit. c DSGVO). Sie stehen im ",
        h.a
          .attr("href", "https://resend.com/legal/dpa")
          .children("Vertrag zur Auftragsverarbeitung von Resend"),
        ".",
      ),
    ),
    h.p(
      "Es gibt keine Werbung und keine Analyse Ihres Verhaltens. Schriften, Skripte und Bilder kommen von dieser Seite selbst.",
    ),

    h.h2("Wenn Sie mir schreiben"),
    h.p(
      "Ich nutze Ihre Angaben, um Ihnen zu antworten (Art. 6 Abs. 1 lit. f DSGVO). Cloudflare nimmt die E-Mail entgegen und leitet sie an mein Postfach bei Gmail weiter, einem Dienst der Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Google kann die E-Mail auch in den USA verarbeiten. Die Google LLC ist nach dem EU-US Data Privacy Framework zertifiziert (Art. 45 DSGVO). Ich lösche Ihre E-Mail, wenn Ihr Anliegen erledigt ist und keine gesetzliche Pflicht entgegensteht.",
    ),

    h.h2("Ihre Rechte"),
    h.p(
      "Sie haben das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18) und Datenübertragbarkeit (Art. 20). Eine E-Mail an die oben genannte Adresse genügt. Eine automatisierte Entscheidung nach Art. 22 DSGVO findet nicht statt.",
    ),
    h.p(
      h.strong(
        "Sie können der Verarbeitung, die auf Art. 6 Abs. 1 lit. f DSGVO beruht, aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit widersprechen (Art. 21 DSGVO).",
      ),
    ),
    h.p(
      "Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel beim Hessischen Beauftragten für Datenschutz und Informationsfreiheit, Wilhelmstraße 7, 65185 Wiesbaden.",
    ),
  );
