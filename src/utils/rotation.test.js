import { nextView, toEmbedUrl, exceedsLinkLimit } from './rotation';

test('rotates in order and wraps', () => {
  const keys = ['makers', 'calendar', 'link-1'];
  expect(nextView(keys, 'makers')).toBe('calendar');
  expect(nextView(keys, 'link-1')).toBe('makers');
  expect(nextView(keys, 'link-9')).toBe('makers');
});

test('converts YouTube links and leaves others alone', () => {
  const embed = 'https://www.youtube.com/embed/abc_123?autoplay=1&mute=1&loop=1&playlist=abc_123';
  expect(toEmbedUrl('https://www.youtube.com/watch?v=abc_123')).toBe(embed);
  expect(toEmbedUrl('https://youtu.be/abc_123')).toBe(embed);
  expect(toEmbedUrl('https://youtube.com/shorts/abc_123')).toBe(embed);
  expect(toEmbedUrl(' https://tinkerhub.org/x ')).toBe('https://tinkerhub.org/x');
});

test('limits enabled links per space', () => {
  const spaces = [{ id: 1 }, { id: 2 }];
  const slides = [1, 2, 3, 4, 5].map((id) => ({ id, enabled: true, space_id: 1 }));
  const add = (space_id, enabled = true) => exceedsLinkLimit(slides, spaces, { space_id, enabled });
  expect(add(1)).toBe(true);
  expect(add(null)).toBe(true);
  expect(add(2)).toBe(false);
  expect(add(1, false)).toBe(false);
  expect(exceedsLinkLimit(slides, spaces, slides[0])).toBe(false); // editing an existing one
});
