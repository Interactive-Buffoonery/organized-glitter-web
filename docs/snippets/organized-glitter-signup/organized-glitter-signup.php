<?php
/**
 * Plugin Name: Organized Glitter Signup Colors
 * Description: Match the MailPoet signup form to the palette on organizedglitter.app.
 * Version: 1.0.0
 */

defined( 'ABSPATH' ) || exit;

// MailPoet prints its scripts directly without running wp_head on iframe pages.
add_filter(
    'script_loader_tag',
    static function ( $tag, $handle ) {
        if ( 'mailpoet_public' !== $handle || '1' !== ( $_GET['mailpoet_form_iframe'] ?? '' ) ) {
            return $tag;
        }

        return $tag . sprintf(
            '<link rel="stylesheet" href="%s"><script defer src="%s"></script>',
            esc_url( plugins_url( 'signup.css', __FILE__ ) ),
            esc_url( plugins_url( 'signup.js', __FILE__ ) )
        );
    },
    10,
    2
);
