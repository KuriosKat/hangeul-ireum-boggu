import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Copy, Check, Sparkles, ArrowRight, Server } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import type { RestoreResponse } from "@shared/schema";

export default function Home() {
  const [brokenText, setBrokenText] = useState("");
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();

  const restoreMutation = useMutation({
    mutationFn: async (text: string): Promise<RestoreResponse> => {
      const response = await apiRequest("POST", "/api/restore", { brokenText: text });
      return response.json();
    },
    onError: (error) => {
      toast({
        title: "복구 실패",
        description: error.message || "텍스트 복구 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brokenText.trim()) {
      toast({
        title: "입력 필요",
        description: "복구할 텍스트를 입력해주세요.",
        variant: "destructive",
      });
      return;
    }
    restoreMutation.mutate(brokenText);
  };

  const handleCopy = async () => {
    if (restoreMutation.data?.restored) {
      try {
        await navigator.clipboard.writeText(restoreMutation.data.restored);
        setCopied(true);
        toast({
          title: "복사 완료",
          description: "복구된 텍스트가 클립보드에 복사되었습니다.",
        });
        setTimeout(() => setCopied(false), 3000);
      } catch {
        toast({
          title: "복사 실패",
          description: "클립보드에 복사할 수 없습니다.",
          variant: "destructive",
        });
      }
    }
  };

  const exampleTexts = [
    { broken: "¾È³çÇÏ¼¼¿ä", description: "CP949 깨짐" },
    { broken: "ÇÑ±Û Å×½ºÆ®", description: "인코딩 오류" },
    { broken: "°¨»çÇÕ´Ï´Ù", description: "EUC-KR 깨짐" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8 max-w-4xl">
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-2 mb-4">
            <div className="p-2 rounded-md bg-primary/10">
              <Sparkles className="w-6 h-6 text-primary" />
            </div>
          </div>
          <h1 className="text-3xl font-bold tracking-tight mb-3">
            깨진 한글 복구기
          </h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            인코딩 오류로 깨진 한글 텍스트를 원래 모습으로 복구합니다.
            EUC-KR, CP949, ISO-8859-1 등 다양한 인코딩 문제를 해결합니다.
          </p>
        </div>

        <div className="grid gap-6">
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <span>깨진 텍스트 입력</span>
              </CardTitle>
              <CardDescription>
                복구하고 싶은 깨진 한글 텍스트를 붙여넣기 하세요
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <Textarea
                  data-testid="input-broken-text"
                  placeholder="예: è°î∏Ç, ¾È³çÇÏ¼¼¿ä"
                  value={brokenText}
                  onChange={(e) => setBrokenText(e.target.value)}
                  className="min-h-[120px] font-mono text-sm resize-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted-foreground">예시:</span>
                  {exampleTexts.map((example, idx) => (
                    <Badge
                      key={idx}
                      variant="secondary"
                      className="cursor-pointer font-mono text-xs"
                      onClick={() => setBrokenText(example.broken)}
                      data-testid={`button-example-${idx}`}
                    >
                      {example.broken}
                    </Badge>
                  ))}
                </div>
                <Button
                  type="submit"
                  disabled={restoreMutation.isPending || !brokenText.trim()}
                  className="w-full"
                  data-testid="button-restore"
                >
                  {restoreMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      복구 중...
                    </>
                  ) : (
                    <>
                      <ArrowRight className="w-4 h-4 mr-2" />
                      복구하기
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {restoreMutation.data && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="pb-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Check className="w-5 h-5 text-primary" />
                    복구 결과
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-xs">
                    {restoreMutation.data.encoding}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 bg-card rounded-md border">
                  <p className="text-2xl font-medium" data-testid="text-restored-result">
                    {restoreMutation.data.restored}
                  </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    data-testid="button-copy"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 mr-2" />
                        복사됨
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 mr-2" />
                        복사하기
                      </>
                    )}
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    신뢰도: {Math.round(restoreMutation.data.confidence * 100)}%
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-lg flex items-center gap-2">
                <Server className="w-5 h-5 text-muted-foreground" />
                MCP Server
              </CardTitle>
              <CardDescription>
                PlayMCP(KakaoMCP)에서 이 서비스를 AI 도구로 사용할 수 있습니다
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="p-3 bg-muted/50 rounded-md font-mono text-sm break-all" data-testid="text-mcp-endpoint">
                <span className="text-muted-foreground">엔드포인트:</span>{" "}
                <span className="text-foreground">{window.location.origin}/mcp</span>
              </div>
              <div className="mt-4 text-sm text-muted-foreground space-y-2">
                <p><strong>사용 가능한 도구:</strong></p>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li><code className="text-xs bg-muted px-1 py-0.5 rounded">restore_korean_text</code> - 깨진 한글 텍스트 복구</li>
                  <li><code className="text-xs bg-muted px-1 py-0.5 rounded">detect_encoding</code> - 텍스트 인코딩 감지</li>
                  <li><code className="text-xs bg-muted px-1 py-0.5 rounded">get_encoding_info</code> - 인코딩 정보 조회</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </div>

        <footer className="mt-12 text-center text-sm text-muted-foreground">
          <p>MCP Protocol 지원 - PlayMCP/KakaoMCP 호환</p>
        </footer>
      </div>
    </div>
  );
}
