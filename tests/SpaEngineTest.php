<?php

namespace JarirAhmed\UniversalSpa\Tests;

use JarirAhmed\UniversalSpa\SpaEngine;
use PHPUnit\Framework\TestCase;

/**
 * Tests for the SpaEngine payload parser.
 *
 * Updated: 2026-06-15T17:16:00+06:00 — Added meta extraction tests,
 * payload structure tests, and edge-case coverage.
 */
class SpaEngineTest extends TestCase
{
    private function doc(string $body, string $headExtra = ''): string
    {
        return '<!DOCTYPE html><html><head><title>My Page</title>'
            . '<meta name="description" content="Test page description">'
            . '<meta property="og:title" content="OG Test Title">'
            . '<style data-spa-layout-style>.layout{}</style>'
            . '<style>.page{color:red}</style>'
            . '<script data-spa-layout-script>layout()</script>'
            . '<script src="/app.js"></script>'
            . '<script>page()</script>'
            . $headExtra
            . '</head><body>' . $body . '</body></html>';
    }

    // ─── Title Extraction ────────────────────────────────────────

    public function testTitleExtracted()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>Hi</main>'));
        $this->assertSame('My Page', $p['title']);
    }

    public function testEmptyTitleWhenMissing()
    {
        $html = '<!DOCTYPE html><html><head></head><body><main data-spa-content>Hi</main></body></html>';
        $p = SpaEngine::toSpaPayload($html);
        $this->assertSame('', $p['title']);
    }

    // ─── Content Extraction ──────────────────────────────────────

    public function testContentIsInnerHtmlOfMarkedElement()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content><p>Hello</p></main>'));
        $this->assertStringContainsString('<p>Hello</p>', $p['content']);
    }

    /** The regression: nested same-name tags + later closing tags must not be slurped in. */
    public function testNestedTagsDoNotOverrunContent()
    {
        $body = '<div data-spa-content>'
              . '<div class="card"><div class="inner">Deep</div></div>'
              . '</div>'
              . '<footer><div>FOOTER MARKER</div></footer>';
        $p = SpaEngine::toSpaPayload($this->doc($body));

        $this->assertStringContainsString('Deep', $p['content']);
        $this->assertStringContainsString('class="card"', $p['content']);
        $this->assertStringNotContainsString('FOOTER MARKER', $p['content']); // old code grabbed this
    }

    public function testMissingContentMarkerYieldsEmptyContent()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main>no marker</main>'));
        $this->assertSame('', $p['content']);
    }

    public function testContentWithInlineScriptsPreserved()
    {
        $body = '<main data-spa-content><p>Hello</p><script>console.log("hi")</script></main>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertStringContainsString('<p>Hello</p>', $p['content']);
        // Script inside content area is preserved in content innerHTML
        $this->assertStringContainsString('console.log', $p['content']);
    }

    // ─── Style Extraction ────────────────────────────────────────

    public function testStyleExcludesLayoutStyle()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>'));
        $this->assertStringContainsString('.page{color:red}', $p['style']);
        $this->assertStringNotContainsString('.layout{}', $p['style']);
    }

    public function testMultiplePageStylesExtracted()
    {
        $extra = '<style>.extra{font-size:14px}</style>';
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>', $extra));
        $this->assertStringContainsString('.page{color:red}', $p['style']);
        $this->assertStringContainsString('.extra{font-size:14px}', $p['style']);
    }

    // ─── Script Extraction ───────────────────────────────────────

    public function testScriptExcludesLayoutAndSrcScripts()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>'));
        $this->assertStringContainsString('page()', $p['script']);
        $this->assertStringNotContainsString('layout()', $p['script']);
        $this->assertStringNotContainsString('app.js', $p['script']);
    }

    // ─── Meta Extraction ─────────────────────────────────────────
    // Updated: 2026-06-15T17:16:00+06:00

    public function testMetaDescriptionExtracted()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>'));
        $this->assertArrayHasKey('meta', $p);
        $this->assertArrayHasKey('description', $p['meta']);
        $this->assertSame('Test page description', $p['meta']['description']);
    }

    public function testMetaOgPropertyExtracted()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>'));
        $this->assertArrayHasKey('og:title', $p['meta']);
        $this->assertSame('OG Test Title', $p['meta']['og:title']);
    }

    public function testMetaEmptyWhenNoMetaTags()
    {
        $html = '<!DOCTYPE html><html><head><title>Bare</title></head>'
              . '<body><main data-spa-content>x</main></body></html>';
        $p = SpaEngine::toSpaPayload($html);
        $this->assertIsArray($p['meta']);
        $this->assertEmpty($p['meta']);
    }

    public function testMetaSkipsTagsWithEmptyContent()
    {
        $html = '<!DOCTYPE html><html><head><title>T</title>'
              . '<meta name="robots" content="">'
              . '</head><body><main data-spa-content>x</main></body></html>';
        $p = SpaEngine::toSpaPayload($html);
        // Empty content meta tags should be skipped
        $this->assertArrayNotHasKey('robots', $p['meta']);
    }

    public function testMultipleMetaTagsExtracted()
    {
        $html = '<!DOCTYPE html><html><head><title>T</title>'
              . '<meta name="author" content="Jarir Ahmed">'
              . '<meta name="keywords" content="php,spa">'
              . '<meta property="og:description" content="OG Desc">'
              . '</head><body><main data-spa-content>x</main></body></html>';
        $p = SpaEngine::toSpaPayload($html);
        $this->assertSame('Jarir Ahmed', $p['meta']['author']);
        $this->assertSame('php,spa', $p['meta']['keywords']);
        $this->assertSame('OG Desc', $p['meta']['og:description']);
    }

    // ─── Payload Structure ───────────────────────────────────────
    // Updated: 2026-06-15T17:16:00+06:00

    public function testEmptyHtmlGivesEmptyPayload()
    {
        $p = SpaEngine::toSpaPayload('');
        $this->assertSame('', $p['title']);
        $this->assertSame('', $p['style']);
        $this->assertSame('', $p['content']);
        $this->assertSame('', $p['script']);
        $this->assertIsArray($p['meta']);
        $this->assertEmpty($p['meta']);
    }

    public function testPayloadHasAllRequiredKeys()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content>x</main>'));
        $this->assertArrayHasKey('title', $p);
        $this->assertArrayHasKey('style', $p);
        $this->assertArrayHasKey('content', $p);
        $this->assertArrayHasKey('script', $p);
        $this->assertArrayHasKey('meta', $p);
    }

    public function testPayloadIsJsonEncodable()
    {
        $p = SpaEngine::toSpaPayload($this->doc('<main data-spa-content><p>Caf&eacute;</p></main>'));
        $json = json_encode($p);
        $this->assertIsString($json);
        $this->assertNotFalse($json);
        $decoded = json_decode($json, true);
        $this->assertArrayHasKey('content', $decoded);
        $this->assertArrayHasKey('meta', $decoded);
    }

    // ─── Edge Cases ──────────────────────────────────────────────
    // Updated: 2026-06-15T17:16:00+06:00

    public function testWhitespaceOnlyHtmlGivesEmptyPayload()
    {
        $p = SpaEngine::toSpaPayload('   ');
        $this->assertSame('', $p['title']);
        $this->assertSame('', $p['content']);
        $this->assertEmpty($p['meta']);
    }

    public function testUnicodeContentPreserved()
    {
        $body = '<main data-spa-content><p>日本語テスト</p></main>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertStringContainsString('日本語テスト', $p['content']);
    }

    public function testSpecialHtmlEntitiesInContent()
    {
        $body = '<main data-spa-content><p>&amp; &lt; &gt; &quot;</p></main>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertStringContainsString('&amp;', $p['content']);
    }

    public function testMultipleContentMarkersUsesFirst()
    {
        $body = '<div data-spa-content>FIRST</div><div data-spa-content>SECOND</div>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertStringContainsString('FIRST', $p['content']);
        $this->assertStringNotContainsString('SECOND', $p['content']);
    }

    public function testDeeplyNestedContentExtracted()
    {
        $body = '<div><section><article data-spa-content>'
              . '<div><div><div><span>DEEP</span></div></div></div>'
              . '</article></section></div>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertStringContainsString('DEEP', $p['content']);
    }

    public function testEmptyContentMarkerYieldsEmptyString()
    {
        $body = '<main data-spa-content></main>';
        $p = SpaEngine::toSpaPayload($this->doc($body));
        $this->assertSame('', $p['content']);
    }
}
