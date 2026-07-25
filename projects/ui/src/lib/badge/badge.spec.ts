import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Badge } from './badge';

describe('Badge', () => {
  let fixture: ComponentFixture<Badge>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [Badge] }).compileComponents();
    fixture = TestBed.createComponent(Badge);
  });

  it('defaults to the neutral tone', () => {
    fixture.detectChanges();
    const span: HTMLElement = fixture.nativeElement.querySelector('.badge');
    expect(span.dataset['tone']).toBe('neutral');
  });

  it('reflects the requested tone', () => {
    fixture.componentRef.setInput('tone', 'accent');
    fixture.detectChanges();
    const span: HTMLElement = fixture.nativeElement.querySelector('.badge');
    expect(span.dataset['tone']).toBe('accent');
  });
});
