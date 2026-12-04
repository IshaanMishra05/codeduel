INSERT INTO problems (title,description,difficulty,language)
SELECT title,description,difficulty,'ANY' FROM (VALUES
 ('Signal Streak','Given n signal readings followed by n integers, return the longest contiguous run of strictly increasing readings. Example: 6 readings [2, 3, 5, 1, 4, 4] yield 3. Constraints: 1 <= n <= 100000.','EASY'),
 ('Bracket Relay','A relay receives a string of round and square brackets. Print VALID if every opening bracket closes in nesting order, otherwise INVALID. Example: [()] is VALID. Up to 100000 characters.','EASY'),
 ('Repeat Window','Given a line of lowercase letters, return the length of the longest substring containing no repeated character. For abcade the answer is 5. The line may be empty and contains at most 100000 characters.','MEDIUM'),
 ('Relay Hops','Given an undirected graph with n stations, m links and source and target IDs, find the minimum number of links in a route. Print -1 if disconnected. IDs are zero-based. n and m are at most 100000.','MEDIUM'),
 ('Cache Budget','Given a budget B and n positive item sizes, find the greatest total size at most B using each item at most once. For B=9 and [3,4,5], return 9. B <= 10000 and n <= 100.','HARD')
) AS starter(title,description,difficulty)
WHERE NOT EXISTS (SELECT 1 FROM problems p WHERE p.title=starter.title);
