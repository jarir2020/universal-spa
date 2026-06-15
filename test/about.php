<?php
require_once __DIR__ . '/../vendor/autoload.php';
\JarirAhmed\UniversalSpa\SpaEngine::start();
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>About - Universal SPA Test</title>
    <meta name="description" content="About page of the Universal SPA demo">
    <meta property="og:title" content="Universal SPA - About">
    <!-- Layout style — persists across navigations -->
    <style data-spa-layout-style>
        body { font-family: 'Segoe UI', sans-serif; background: #f0f4f8; padding: 20px; margin: 0; }
        nav a { margin-right: 15px; text-decoration: none; color: #0056b3; font-weight: bold; transition: color 0.2s; }
        nav a:hover { color: #003d82; }
        nav a.active { color: #d9534f; text-decoration: underline; }
        h2 { margin-top: 0; }
    </style>
    <!-- Page-specific style — swapped on navigation (CSS scoping fix) -->
    <style>
        main { background: #eef2ff; padding: 20px; margin-top: 20px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); border-left: 4px solid #4f46e5; }
        .about-highlight { color: #2196F3; font-style: italic; }
    </style>
</head>
<body>
    <h2>Universal SPA Testing Sandbox</h2>
    <nav>
        <a href="index.php" data-spa>Home</a>
        <a href="about.php" data-spa>About Us</a>
    </nav>
    
    <main data-spa-content>
        <h1 style="color: #2196F3;">About Us</h1>
        <p>This is the second page. The JS successfully intercepted the click and replaced this container.</p>
        <p class="about-highlight">Notice the different background color and border — CSS scoping works!</p>
        <p><strong>Server Time:</strong> <?php echo date('Y-m-d H:i:s'); ?></p>
        <p id="about-script-test">Script status: NOT executed</p>
        <!-- This inline script should execute on SPA navigation thanks to the fix -->
        <script>
            document.getElementById('about-script-test').textContent = 'Script status: EXECUTED ✓';
            document.getElementById('about-script-test').style.color = '#16a34a';
        </script>
    </main>

    <script src="../resources/js/jarir-spa.js"></script>
    <script data-spa-layout-script>
        window.spaApp = new JarirSpa({
            mode: 'json',
            progressBar: true,
            transition: true,
            transitionDuration: 200
        });
    </script>
</body>
</html>
