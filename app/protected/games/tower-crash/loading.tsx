"use client";
import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";
export default function TowerCrashLoading() { return <GameLoadingScreen gameId="tower-crash" progress={useGameLoader(false)} />; }
