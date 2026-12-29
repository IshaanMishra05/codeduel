import { Download } from "lucide-react";
import toast from "react-hot-toast";

export function ShareCard({
  title,
  subtitle,
  detail,
  file,
  label,
  accent = "#c4f56a",
}: {
  title: string;
  subtitle: string;
  detail: string;
  file: string;
  label: string;
  accent?: string;
}) {
  function save() {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const g = canvas.getContext("2d");
    if (!g) {
      toast.error("This browser can't export a card.");
      return;
    }
    g.fillStyle = "#101014";
    g.fillRect(0, 0, 1200, 630);
    g.fillStyle = "#2b2835";
    for (let y = 0; y < 630; y += 26)
      for (let x = 0; x < 1200; x += 26) g.fillRect(x, y, 2, 2);
    g.strokeStyle = "#a78bfa90";
    g.lineWidth = 2;
    for (let i = 0; i < 48; i++) {
      g.beginPath();
      g.ellipse(1105, 255, 175, 355, i * 0.045, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = "#c4afff";
    g.font = 'bold 38px "Space Grotesk",sans-serif';
    g.fillText("〈〉CodeDuel", 54, 92);
    g.fillStyle = accent;
    g.font = 'bold 82px "Space Grotesk",sans-serif';
    g.fillText(title, 64, 310, 714);
    g.fillStyle = "#f3f2f6";
    g.font = '40px "JetBrains Mono",monospace';
    g.fillText(subtitle, 64, 395, 680);
    g.fillStyle = "#c6c0da";
    g.font = '26px "JetBrains Mono",monospace';
    g.fillText(detail, 64, 557, 780);
    canvas.toBlob((blob) => {
      if (!blob) {
        toast.error("Could not save this card.");
        return;
      }
      const link = document.createElement("a");
      link.download = "codeduel-" + file + ".png";
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    });
  }
  return (
    <button className="secondary" onClick={save}>
      <Download size={16} aria-hidden="true" />
      {label}
    </button>
  );
}
