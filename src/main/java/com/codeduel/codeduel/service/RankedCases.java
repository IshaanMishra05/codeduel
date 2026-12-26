package com.codeduel.codeduel.service;

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.StringJoiner;
import com.codeduel.codeduel.service.RankedJudge.Case;

/** The database snapshots these inputs once so both opponents receive the same suite. */
public final class RankedCases {
  private static final SecureRandom random = new SecureRandom();

  private RankedCases() {}

  public static List<Case> generate(String problem) {
    var cases = new ArrayList<Case>();
    for (int i = 0; i < 6; i++) {
      cases.add(switch (problem) {
        case "Signal Streak" -> streak();
        case "Bracket Relay" -> brackets(i % 2 == 0);
        case "Repeat Window" -> window();
        case "Relay Hops" -> hops(i % 3 == 0);
        case "Cache Budget" -> budget();
        default -> throw new IllegalArgumentException("Unknown ranked generator");
      });
    }
    return cases;
  }

  private static Case streak() {
    int size = random.nextInt(10, 101);
    int value = random.nextInt(-200, 201), best = 1, run = 1;
    var line = new StringJoiner(" ").add(Integer.toString(value));
    for (int i = 1; i < size; i++) {
      int delta = random.nextInt(-2, 6);
      value += delta;
      run = delta > 0 ? run + 1 : 1;
      best = Math.max(best, run);
      line.add(Integer.toString(value));
    }
    return new Case(size + "\n" + line + "\n", Integer.toString(best));
  }

  private static Case brackets(boolean valid) {
    var word = new StringBuilder();
    var stack = new ArrayDeque<Character>();
    int size = random.nextInt(8, 64);
    for (int i = 0; i < size; i++) {
      if (!stack.isEmpty() && random.nextBoolean()) word.append(stack.pop());
      else {
        boolean round = random.nextBoolean();
        word.append(round ? '(' : '[');
        stack.push(round ? ')' : ']');
      }
    }
    while (!stack.isEmpty()) word.append(stack.pop());
    if (!valid) {
      int at = random.nextInt(word.length());
      word.setCharAt(at, switch (word.charAt(at)) {
        case '(' -> '['; case '[' -> '('; case ')' -> ']'; default -> ')';
      });
    }
    return new Case(word + "\n", valid ? "VALID" : "INVALID");
  }

  private static Case window() {
    int size = random.nextInt(8, 100);
    int[] last = new int[26];
    var word = new StringBuilder();
    int start = 0, best = 0;
    for (int i = 0; i < size; i++) {
      int letter = random.nextInt(26);
      word.append((char) ('a' + letter));
      start = Math.max(start, last[letter]);
      best = Math.max(best, i - start + 1);
      last[letter] = i + 1;
    }
    return new Case(word + "\n", Integer.toString(best));
  }

  private static Case hops(boolean disconnected) {
    int size = random.nextInt(8, 27);
    var vertices = new ArrayList<Integer>();
    for (int i = 0; i < size; i++) vertices.add(i);
    Collections.shuffle(vertices, random);
    var neighbors = new ArrayList<List<Integer>>();
    for (int i = 0; i < size; i++) neighbors.add(new ArrayList<>());
    var edges = new ArrayList<String>();
    for (int i = 0; i < size; i++) {
      for (int j = i + 1; j < size; j++) {
        if (disconnected && i < size / 2 && j >= size / 2) continue;
        if (j != i + 1 && random.nextInt(8) != 0) continue;
        int a = vertices.get(i), b = vertices.get(j);
        edges.add(a + " " + b);
        neighbors.get(a).add(b);
        neighbors.get(b).add(a);
      }
    }
    Collections.shuffle(edges, random);
    int source = vertices.getFirst(), target = vertices.getLast();
    int[] distance = new int[size];
    Arrays.fill(distance, -1);
    var queue = new ArrayDeque<Integer>();
    queue.add(source);
    distance[source] = 0;
    while (!queue.isEmpty()) {
      int u = queue.remove();
      for (int v : neighbors.get(u)) {
        if (distance[v] >= 0) continue;
        distance[v] = distance[u] + 1;
        queue.add(v);
      }
    }
    return new Case(size + " " + edges.size() + " " + source + " " + target + "\n"
        + String.join("\n", edges) + "\n", Integer.toString(distance[target]));
  }

  private static Case budget() {
    int limit = random.nextInt(30, 350), size = random.nextInt(4, 11);
    var line = new StringJoiner(" ");
    boolean[] reachable = new boolean[limit + 1];
    reachable[0] = true;
    for (int i = 0; i < size; i++) {
      int item = random.nextInt(2, 105);
      line.add(Integer.toString(item));
      for (int sum = limit; sum >= item; sum--) reachable[sum] |= reachable[sum - item];
    }
    int best = limit;
    while (!reachable[best]) best--;
    return new Case(limit + " " + size + "\n" + line + "\n", Integer.toString(best));
  }
}
