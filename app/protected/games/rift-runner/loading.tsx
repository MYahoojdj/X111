"use client";
import { GameLoadingScreen, useGameLoader } from "@/components/games/game-loading-screen";
export default function Loading() { return <GameLoadingScreen gameId="rift-runner" progress={useGameLoader(false)} />; }
