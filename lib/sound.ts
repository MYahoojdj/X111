import { playEffect } from "./audio-manager";

export function playClick() {
    void playEffect("/sounds/button-click.mp3");
}
