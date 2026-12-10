import { Injectable, MessageEvent } from "@nestjs/common";
import { filter, map, Observable, Subject } from "rxjs";
import { AgentEvent } from "../../common/domain";

@Injectable()
export class AgentEventBusService {
  private readonly subject = new Subject<AgentEvent>();

  publish(event: AgentEvent): void {
    this.subject.next(event);
  }

  stream(investigationId: string): Observable<MessageEvent> {
    return this.subject.asObservable().pipe(
      filter((event) => event.investigationId === investigationId),
      map((event) => ({ data: event })),
    );
  }
}
