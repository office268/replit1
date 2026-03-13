import { useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { 
  getGetOpenaiConversationQueryKey, 
  getListOpenaiMessagesQueryKey 
} from '@workspace/api-client-react';

export type SearchStatus = {
  type: "searching" | "fetching";
  iteration: number;
  query?: string;
  url?: string;
};

export type SearchParams = {
  siteFilter?: string;
  maxResults: number;
  searchDepth: "basic" | "advanced";
};

export function useChatStream(conversationId: number) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [searchStatus, setSearchStatus] = useState<SearchStatus | null>(null);
  const queryClient = useQueryClient();

  const sendMessage = useCallback(async (content: string, params?: SearchParams) => {
    setIsStreaming(true);
    setStreamingText('');
    setSearchStatus(null);

    const convKey = getGetOpenaiConversationQueryKey(conversationId);
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    queryClient.setQueryData(convKey, (old: any) => {
      if (!old) return old;
      return {
        ...old,
        messages: [
          ...old.messages,
          {
            id: Date.now(),
            conversationId,
            role: 'user',
            content,
            createdAt: new Date().toISOString()
          }
        ]
      };
    });

    try {
      const res = await fetch(`/api/openai/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          ...(params?.siteFilter ? { siteFilter: params.siteFilter } : {}),
          ...(params?.maxResults ? { maxResults: params.maxResults } : {}),
          ...(params?.searchDepth ? { searchDepth: params.searchDepth } : {}),
        })
      });

      if (!res.body) throw new Error('No stream body available');
      
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulatedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n').filter(l => l.trim().startsWith('data: '));

        for (const line of lines) {
          const dataStr = line.replace(/^data:\s*/, '').trim();
          if (!dataStr || dataStr === '[DONE]') continue;

          try {
            const data = JSON.parse(dataStr);
            if (data.type === 'searching') {
              setSearchStatus({ type: "searching", iteration: data.iteration, query: data.query });
            } else if (data.type === 'fetching') {
              setSearchStatus({ type: "fetching", iteration: data.iteration, url: data.url });
            } else if (data.content) {
              setSearchStatus(null);
              accumulatedText += data.content;
              setStreamingText(accumulatedText);
            } else if (data.done) {
              // Finished
            }
          } catch (e) {
            console.error("[useChatStream] Error parsing chunk", dataStr, e);
          }
        }
      }
    } catch (error) {
      console.error("[useChatStream] Stream failed", error);
    } finally {
      setIsStreaming(false);
      setSearchStatus(null);
      queryClient.invalidateQueries({ queryKey: convKey });
      queryClient.invalidateQueries({ queryKey: getListOpenaiMessagesQueryKey(conversationId) });
    }
  }, [conversationId, queryClient]);

  return { sendMessage, isStreaming, streamingText, searchStatus };
}
