import GameQuizPaused from "@/app/components/GameQuiz/GameQuizPaused";

export default function GameQuizLayout({ children }: { children: React.ReactNode }) {
  return <GameQuizPaused>{children}</GameQuizPaused>;
}
