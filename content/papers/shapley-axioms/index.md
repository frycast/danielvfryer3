---
title: "Shapley values for feature selection: the good, the bad and the axioms"
authors:
  - Danny Fryer, PhD
  - Inga Strumke
  - Hien Nguyen
date: 2021-02-01T00:00:00Z
summary: If I wanted to leave a few variables out of a model, I might start by removing those with the smallest Shapley values. This seems reasonable enough. In this paper we give some examples in which it works out rather badly, and explain why.
abstract: The Shapley value has become popular in the Explainable AI (XAI) literature, thanks, to a large extent, to a solid theoretical foundation, including four “favourable and fair” axioms for attribution in transferable utility games. The Shapley value is provably the only solution concept satisfying these axioms. In this paper, we introduce the Shapley value and draw attention to its recent uses as a feature selection tool. We call into question this use of the Shapley value, using simple, abstract ‘toy’ counterexamples to illustrate that the axioms may work against the goals of feature selection. From this, we develop a number of insights that are then investigated in concrete simulation settings, with a variety of Shapley value formulations, including SHapley Additive exPlanations (SHAP) and Shapley Additive Global importancE (SAGE).
image:
  caption: A secret-holder style payoff
---
