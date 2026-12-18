//! Casca fina do aplicativo para Windows (MASTER_SPECIFICATION 17.4).
//!
//! Abre em janela própria o mesmo sistema hospedado do PWA. Não contém regra de negócio nem tela
//! própria (24.2, item 17). O conteúdo remoto não recebe nenhuma permissão nativa: as poucas
//! funções nativas ficam aqui, ligadas aos eventos de navegação e de janela.

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use url::Url;

/// Endereço do sistema, definido na compilação de cada variante ("Marilda Jóias (teste)" e "Marilda Jóias").
const ENDERECO_APP: &str = env!("LOJA_ENDERECO");
const VERSAO: &str = env!("CARGO_PKG_VERSION");

/// Navegação permitida: só a origem da aplicação e a página local de "Sem internet".
fn navegacao_permitida(destino: &Url, origem_app: &Url) -> bool {
    match destino.scheme() {
        "tauri" | "about" | "data" => true,
        "http" if destino.host_str() == Some("tauri.localhost") => true,
        "https" => {
            destino.host_str() == Some("tauri.localhost")
                || (destino.host_str() == origem_app.host_str() && destino.port_or_known_default() == origem_app.port_or_known_default())
        }
        _ => false,
    }
}

/// Links externos aceitos abrem no programa padrão do Windows (17.4, item 5).
fn abrir_fora(destino: &Url) -> bool {
    matches!(destino.scheme(), "https" | "tel" | "mailto")
}

pub fn run() {
    let origem_app = Url::parse(ENDERECO_APP).expect("LOJA_ENDERECO inválido");

    tauri::Builder::default()
        // Abrir de novo traz a janela existente para a frente; nunca há duas (17.4, item 2).
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(janela) = app.get_webview_window("principal") {
                let _ = janela.unminimize();
                let _ = janela.show();
                let _ = janela.set_focus();
            }
        }))
        // Lembra tamanho e posição (17.4, item 1).
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            let origem = origem_app.clone();
            let identificacao = format!(
                "Object.defineProperty(window, '__APP_DESKTOP__', {{ value: Object.freeze({{ versao: '{VERSAO}' }}), writable: false, configurable: false }});\
                 window.__LOJA_ENDERECO__ = '{ENDERECO_APP}';\
                 {}",
                if cfg!(debug_assertions) { "" } else { "document.addEventListener('contextmenu', function (e) { e.preventDefault(); });" }
            );
            let app_handle = app.handle().clone();
            let app_handle_janela = app.handle().clone();
            let janela = WebviewWindowBuilder::new(app, "principal", WebviewUrl::App("index.html".into()))
                .title(app.package_info().name.clone())
                .min_inner_size(1024.0, 640.0)
                .inner_size(1366.0, 768.0)
                .maximized(true)
                .zoom_hotkeys_enabled(true) // Ctrl + e Ctrl - (17.4, item 8)
                .initialization_script(&identificacao)
                .on_navigation(move |destino| {
                    if navegacao_permitida(destino, &origem) {
                        return true;
                    }
                    if abrir_fora(destino) {
                        let _ = app_handle.opener().open_url(destino.as_str(), None::<&str>);
                    }
                    false
                })
                // Links com target="_blank" (WhatsApp, telefone, e-mail) pedem janela nova em vez de
                // navegar: nunca abre janela dentro do app; links aceitos vão para o programa padrão.
                .on_new_window(move |destino, _recursos| {
                    if abrir_fora(&destino) {
                        let _ = app_handle_janela.opener().open_url(destino.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .on_download(|_webview, evento| {
                    // Arquivos vão para Downloads, como no navegador (17.4, item 6).
                    matches!(evento, DownloadEvent::Requested { .. } | DownloadEvent::Finished { .. })
                })
                .build()?;
            let _ = janela.set_focus();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("erro ao abrir o aplicativo");
}

#[cfg(test)]
mod testes {
    use super::*;

    fn u(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn so_a_origem_da_aplicacao_navega_dentro_da_janela() {
        let app = u("https://loja.exemplo.dev/");
        assert!(navegacao_permitida(&u("https://loja.exemplo.dev/vendas"), &app));
        assert!(navegacao_permitida(&u("tauri://localhost/index.html"), &app));
        assert!(navegacao_permitida(&u("http://tauri.localhost/index.html"), &app));
        assert!(!navegacao_permitida(&u("https://outro.site/"), &app));
        assert!(!navegacao_permitida(&u("https://loja.exemplo.dev.golpe.com/"), &app));
        assert!(!navegacao_permitida(&u("http://loja.exemplo.dev/"), &app));
        assert!(!navegacao_permitida(&u("file:///C:/Windows/"), &app));
    }

    #[test]
    fn so_esquemas_aceitos_abrem_fora() {
        assert!(abrir_fora(&u("https://wa.me/5548999991234")));
        assert!(abrir_fora(&u("tel:+5548999991234")));
        assert!(abrir_fora(&u("mailto:loja@exemplo.com")));
        assert!(!abrir_fora(&u("file:///C:/Windows/")));
        assert!(!abrir_fora(&u("javascript:alert(1)")));
        assert!(!abrir_fora(&u("ms-settings:privacy")));
    }
}
