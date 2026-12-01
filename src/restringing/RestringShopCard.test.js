import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import RestringShopCard from "./RestringShopCard.jsx";

const garage = {
  id: 1,
  name: "The Tennis Garage",
  address: { line1: "12 Main St", city: "Los Angeles", state: "CA", zip: "90066" },
};

const render = (vendor) =>
  renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(RestringShopCard, { vendor, rating: 5 })));

// The two anchors, in order: the card, then Directions (if any).
const anchors = (html) => [...html.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/g)].map((match) => match[0]);

test("clicking the card goes to the shop's page, from its name (not hardcoded)", () => {
  const [card] = anchors(render(garage));
  assert.match(card, /class="rsx-shop__pick"/);
  assert.match(card, /href="\/thetennisgarage"/);
  assert.match(card, /The Tennis Garage/);
  const other = anchors(render({ ...garage, id: 2, name: "Racket & String Co." }))[0];
  assert.match(other, /href="\/racketstringco"/);
});

test("Directions only opens maps: it's its own link, outside the card's link", () => {
  const html = render(garage);
  const [card, directions] = anchors(html);
  assert.doesNotMatch(card, /Directions/, "Directions isn't inside the card link");
  assert.match(directions, /class="rsx-shop__dir"/);
  assert.match(directions, /href="https:\/\/www\.google\.com\/maps[^"]*"/);
  assert.match(directions, /target="_blank"/);
  assert.doesNotMatch(directions, /thetennisgarage"/, "and doesn't go to the shop page");
});

test("the card is never disabled, so a tap during loading still goes to the shop", () => {
  assert.doesNotMatch(anchors(render(garage))[0], /disabled|aria-disabled/);
});

test("the card: area, distance and rating; at most two chips; a labelled Directions icon", () => {
  const html = render({ ...garage, neighborhood: "Mar Vista", distance_miles: 0.5, turnaround_days: 1 });
  const [card, directions] = anchors(html);
  assert.match(card, /Mar Vista · 0\.5 mi · 5\.0\u00a0★/);
  assert.match(card, /Ready in 1 day/);
  assert.doesNotMatch(card, /See the shop|strings in stock|Bring your own/);
  assert.match(directions, /aria-label="Directions to The Tennis Garage"/);
});
