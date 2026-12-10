export function shouldQueueBrowserCrawl(crawlIntent?: string): boolean {
  return crawlIntent !== "public_content_only";
}
