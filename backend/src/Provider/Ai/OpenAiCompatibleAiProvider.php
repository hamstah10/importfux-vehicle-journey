<?php

declare(strict_types=1);

namespace App\Provider\Ai;

use App\Provider\ProviderException;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/** Any OpenAI-compatible /chat/completions endpoint. The response is validated against the frontend contract. */
final class OpenAiCompatibleAiProvider implements AiProviderInterface
{
    private const SYSTEM = <<<'TXT'
Du bist ein technischer Assistent für die Umrüstung importierter Fahrzeuge auf einen Zielmarkt. Antworte auf Deutsch.
Regeln: Erfinde niemals Codierwerte, Parameter, Teilenummern, Rechtsanforderungen oder Ausstattungen. Kennzeichne Unsicherheit.
Nenne fehlende Angaben. Nutze nur den mitgelieferten Kontext und allgemein bekanntes Wissen; gib Quellen nur an, wenn sie real und konkret sind.
Antworte ausschließlich als JSON-Objekt: {"message":{"content":string},"sources":[{"title":string,"url":string}],
"uncertainty":"niedrig"|"mittel"|"hoch"|"unbekannt","missingInfo":[string],
"drafts":[{"type":"task"|"matrix"|"knowledge","data":{...string-Felder...}}]}. Entwürfe sind Vorschläge, die der Nutzer einzeln prüft.
TXT;

    public function __construct(private readonly HttpClientInterface $http, private readonly string $baseUrl, private readonly string $apiKey, private readonly string $model) {}

    public function isConfigured(): bool { return $this->baseUrl !== '' && $this->apiKey !== '' && $this->model !== ''; }

    public function chat(string $template, array $messages, array $context): array
    {
        $payload = [
            'model' => $this->model,
            'response_format' => ['type' => 'json_object'],
            'messages' => [
                ['role' => 'system', 'content' => self::SYSTEM],
                ['role' => 'system', 'content' => 'Vorlage: '.$template."\nKontext (vom Nutzer ausgewählt):\n".json_encode($context, \JSON_UNESCAPED_UNICODE | \JSON_PRETTY_PRINT)],
                ...array_map(fn ($m) => ['role' => $m['role'], 'content' => $m['content']], $messages),
            ],
        ];
        try {
            $res = $this->http->request('POST', rtrim($this->baseUrl, '/').'/chat/completions', [
                'headers' => ['Authorization' => 'Bearer '.$this->apiKey], 'json' => $payload, 'timeout' => 80,
            ]);
            $status = $res->getStatusCode();
            if ($status >= 400) { throw new ProviderException("KI-Provider antwortete mit HTTP $status."); }
            $body = $res->toArray(false);
        } catch (ProviderException $e) {
            throw $e;
        } catch (\Throwable) {
            throw new ProviderException('KI-Provider nicht erreichbar.');
        }
        $content = $body['choices'][0]['message']['content'] ?? null;
        $d = \is_string($content) ? json_decode($content, true) : null;
        if (!\is_array($d) || !\is_string($d['message']['content'] ?? null)) { throw new ProviderException('KI-Antwort entspricht nicht dem Vertrag.'); }
        $unc = \in_array($d['uncertainty'] ?? null, ['niedrig', 'mittel', 'hoch', 'unbekannt'], true) ? $d['uncertainty'] : 'unbekannt';
        $sources = [];
        foreach (\is_array($d['sources'] ?? null) ? $d['sources'] : [] as $s) {
            if (\is_array($s) && \is_string($s['title'] ?? null)) { $sources[] = ['title' => $s['title'], 'url' => \is_string($s['url'] ?? null) ? $s['url'] : '']; }
        }
        $drafts = [];
        foreach (\is_array($d['drafts'] ?? null) ? $d['drafts'] : [] as $dr) {
            if (!\is_array($dr) || !\in_array($dr['type'] ?? null, ['task', 'matrix', 'knowledge'], true) || !\is_array($dr['data'] ?? null)) { continue; }
            $data = array_filter($dr['data'], fn ($v) => \is_string($v) || \is_int($v) || \is_float($v) || $v === null);
            $drafts[] = ['type' => $dr['type'], 'data' => $data];
        }

        return [
            'message' => ['content' => $d['message']['content']], 'sources' => $sources, 'uncertainty' => $unc,
            'missingInfo' => array_values(array_filter(\is_array($d['missingInfo'] ?? null) ? $d['missingInfo'] : [], 'is_string')),
            'drafts' => $drafts,
        ];
    }
}
