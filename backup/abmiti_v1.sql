/*
SQLyog Ultimate v13.1.1 (64 bit)
MySQL - 8.0.46-0ubuntu0.24.04.6 : Database - abmiti_v1
*********************************************************************
*/

/*!40101 SET NAMES utf8 */;

/*!40101 SET SQL_MODE=''*/;

/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
CREATE DATABASE /*!32312 IF NOT EXISTS*/`abmiti_v1` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;

USE `abmiti_v1`;

/*Table structure for table `accounts` */

DROP TABLE IF EXISTS `accounts`;

CREATE TABLE `accounts` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `type` enum('bank','mobile') NOT NULL,
  `account_number` text,
  `bank_name` text,
  `provider` enum('bkash','nagad','rocket') DEFAULT NULL,
  `balance` decimal(15,2) NOT NULL DEFAULT '0.00',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_accounts_user_type` (`user_id`,`type`),
  KEY `idx_accounts_user_active` (`user_id`,`is_active`),
  CONSTRAINT `fk_accounts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `accounts` */

/*Table structure for table `blog_posts` */

DROP TABLE IF EXISTS `blog_posts`;

CREATE TABLE `blog_posts` (
  `id` varchar(36) NOT NULL,
  `title` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `excerpt` text,
  `content` longtext NOT NULL,
  `published` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `thumbnail_url` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `blog_posts` */

/*Table structure for table `budget_line_categories` */

DROP TABLE IF EXISTS `budget_line_categories`;

CREATE TABLE `budget_line_categories` (
  `budget_line_id` varchar(36) NOT NULL,
  `budget_id` varchar(36) NOT NULL,
  `category_id` varchar(36) NOT NULL,
  PRIMARY KEY (`budget_line_id`,`category_id`),
  UNIQUE KEY `uq_budget_line_categories_budget_category` (`budget_id`,`category_id`),
  KEY `fk_budget_line_categories_category` (`category_id`),
  CONSTRAINT `fk_budget_line_categories_budget` FOREIGN KEY (`budget_id`) REFERENCES `budgets` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_budget_line_categories_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_budget_line_categories_line` FOREIGN KEY (`budget_line_id`) REFERENCES `budget_lines` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `budget_line_categories` */

insert  into `budget_line_categories`(`budget_line_id`,`budget_id`,`category_id`) values 
('3e7a68ae-cb4d-47e3-9f6e-8cc58024fd59','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','203f18b3-3dba-4583-8744-9a85fddcc21f'),
('afe4c906-232f-4870-ae82-1c6f96e064c4','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','233116a2-c68b-4285-8b8d-b499456cce66'),
('f3e23983-a0c1-4626-b16b-e85ed8cb20dd','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','67e5872e-2dfb-447a-9c77-142ec81b60dc'),
('ada89155-6816-45af-b27d-2e22b6520c47','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','6b1b265b-978b-46fe-9934-b642a274cce0'),
('3a794f0f-36cf-44e5-aaee-5516be264045','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','af4b7a97-a373-414e-90f9-d61460b662d1'),
('afe4c906-232f-4870-ae82-1c6f96e064c4','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','b72445bc-c4f9-4cd7-b9a3-3959a54f8174'),
('afe4c906-232f-4870-ae82-1c6f96e064c4','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','b8bceff5-5d7d-469f-8bdd-1fda72f96559'),
('7e307002-4a78-4a0b-a519-bed5488ef546','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','bb0dd9f8-222f-492c-ae1b-1e0d66c25cf6'),
('ada89155-6816-45af-b27d-2e22b6520c47','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','e02bdbdd-8bdd-431d-9828-1e01e3cbc38b'),
('3147f0d2-af1c-46d5-8332-528bafd93545','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','f17ec2a9-7490-44fb-9960-db9025ee8c19'),
('afe4c906-232f-4870-ae82-1c6f96e064c4','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','f6d6bc42-ea37-4d8a-860f-b722294c291c'),
('dea0e0e4-f428-4358-b7aa-1a621e1c99da','e21976a6-c966-454f-bdaf-b952885de6e2','203f18b3-3dba-4583-8744-9a85fddcc21f'),
('3bcd65fc-45fb-4f4f-afda-93118b59de70','e21976a6-c966-454f-bdaf-b952885de6e2','233116a2-c68b-4285-8b8d-b499456cce66'),
('ed4a900c-1190-452a-82cc-e6b85ad2d945','e21976a6-c966-454f-bdaf-b952885de6e2','6b1b265b-978b-46fe-9934-b642a274cce0'),
('d6f8cb1b-8023-4e6d-ac0b-665d2c31d912','e21976a6-c966-454f-bdaf-b952885de6e2','af4b7a97-a373-414e-90f9-d61460b662d1'),
('3bcd65fc-45fb-4f4f-afda-93118b59de70','e21976a6-c966-454f-bdaf-b952885de6e2','b72445bc-c4f9-4cd7-b9a3-3959a54f8174'),
('3bcd65fc-45fb-4f4f-afda-93118b59de70','e21976a6-c966-454f-bdaf-b952885de6e2','b8bceff5-5d7d-469f-8bdd-1fda72f96559'),
('b9172757-5db0-4778-90c3-bb6441f5e7b2','e21976a6-c966-454f-bdaf-b952885de6e2','bb0dd9f8-222f-492c-ae1b-1e0d66c25cf6'),
('ed4a900c-1190-452a-82cc-e6b85ad2d945','e21976a6-c966-454f-bdaf-b952885de6e2','e02bdbdd-8bdd-431d-9828-1e01e3cbc38b'),
('6b2854e0-4dae-4597-9dd6-f649419076e5','e21976a6-c966-454f-bdaf-b952885de6e2','f17ec2a9-7490-44fb-9960-db9025ee8c19'),
('3bcd65fc-45fb-4f4f-afda-93118b59de70','e21976a6-c966-454f-bdaf-b952885de6e2','f6d6bc42-ea37-4d8a-860f-b722294c291c');

/*Table structure for table `budget_lines` */

DROP TABLE IF EXISTS `budget_lines`;

CREATE TABLE `budget_lines` (
  `id` varchar(36) NOT NULL,
  `budget_id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `icon` varchar(20) DEFAULT 0xF09F93A6,
  `color` varchar(7) DEFAULT '#4A7C59',
  `allocation_method` enum('percentage','fixed') NOT NULL,
  `allocation_value` decimal(10,4) NOT NULL,
  `sort_order` smallint DEFAULT '0',
  `is_active` tinyint(1) DEFAULT '1',
  `note` text,
  PRIMARY KEY (`id`),
  KEY `idx_budget_lines_budget` (`budget_id`),
  CONSTRAINT `fk_budget_lines_budget` FOREIGN KEY (`budget_id`) REFERENCES `budgets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `budget_lines` */

insert  into `budget_lines`(`id`,`budget_id`,`name`,`icon`,`color`,`allocation_method`,`allocation_value`,`sort_order`,`is_active`,`note`) values 
('3147f0d2-af1c-46d5-8332-528bafd93545','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:qoi5cVuBuUU5rvgx:8F8eK31B9Xy3YSFqRqwUog==:VTuT7wwoetOHFZguLeVtQYs=','?','#7C3AED','percentage',5.0000,5,1,'abmiti:v1:hDyOebPt/wazAPjL:hHshLs3zusjrWh2ImlPnJA==:PXf9r/TBJvlUjeIHSZIfkzBjG0+o6RfnN8o='),
('3a794f0f-36cf-44e5-aaee-5516be264045','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:fQ6cw7O5VSKqUFUS:ZfLN+Rwrq5royb9Vh6xVpg==:deFKHJPIj4H6Wa/xkgc=','?️','#0F766E','percentage',5.0000,4,1,'abmiti:v1:jpFAdWmTZXsxxpDt:8mLcZuuvY4xT4dTZ2X9jQQ==:gwOwWPLG+5bOytQ+9pw='),
('3bcd65fc-45fb-4f4f-afda-93118b59de70','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:C2/NowGJajjC9Vis:RIzmmsv6DDOOqcYI3kKK3Q==:nX8RdQNh3+yXklc=','?','#4A7C59','percentage',50.0000,0,1,'abmiti:v1:f+oaUGf/ujT2RmUq:ZkJy6cudO2jv+BkF2AaArg==:yHXskfjDZfeeNovKBHLUPZ4MtfxZr0nD2SaEjaqSsKBOtkhZwlMJPU2vbb5QPzYz8w=='),
('3e7a68ae-cb4d-47e3-9f6e-8cc58024fd59','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:hG+SNDZE66RdLr0L:lQEjU+5Fna0B+Gd10387lQ==:h4PdDAf5c6TBgb8y+w==','?','#DB2777','percentage',10.0000,2,1,'abmiti:v1:ziIBmxbr6D1KPL5p:usPTo3THOhHla7YoZe2eSA==:3x83ISvy/Dxp4Y4CGKZyDEsSnIpYw7P8NqNSgcus4N4XTYs='),
('6b2854e0-4dae-4597-9dd6-f649419076e5','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:ucjN+sFl7mO7+UPr:EQF59xCWNk7cmxJ4hvkeGQ==:04Aom7SalzSm33/Ysk6TDjw=','?','#7C3AED','percentage',5.0000,5,1,'abmiti:v1:jFmqbmTknL9G3fz9:sgnKfmhznsso6oiZjWrS/A==:LddDy0GZXoqunswZ6gM10Ae3yrMKH7riAvg='),
('7e307002-4a78-4a0b-a519-bed5488ef546','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:sDpvpbZiFrW8V6T7:trXw/vLzaGfYUs5gIxXeRA==:fRFF7uLVMiHKcw==','?','#2563EB','percentage',25.0000,1,1,'abmiti:v1:4DFHETMBxYgtO1pv:cp6YeOCrLHMHfGOYE+ZdkA==:AW53RUIbJRxdmjLtQsTdvRwdFKKeCX16yjmnD1LWHEOABsyHdq+Y'),
('ada89155-6816-45af-b27d-2e22b6520c47','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:RNxtTfpI6V6Js3A8:cWDspsvF2RNS+8hHPxBrFg==:TE4tUT5OTRZP7BNF/iFCx3/kPw==','?','#D4973E','percentage',5.0000,3,1,'abmiti:v1:JUOKlcjhC3iCL8Ms:trc/AQRBPdatj1EuH3pvZA==:xxamKinljMJOmua1xkjtqbkxSFkqFl90wLba'),
('afe4c906-232f-4870-ae82-1c6f96e064c4','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:cozZ5Uw8j2I5MAXv:INWcKkphZS7antKT7DK/xw==:GYbzgQPF9Ovxoao=','?','#4A7C59','percentage',50.0000,0,1,'abmiti:v1:SBdRF+kQXedn6ZV+:evH2fNPlkjNUmJ7kGo0MZA==:tCSVVJAlkL4sC1p8SPtYV1U/vkEBvG3UdRanJ0UMwoWCCafKs3vqbZlhPOSBiDftjw=='),
('b9172757-5db0-4778-90c3-bb6441f5e7b2','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:Cr+av1SocR5ncNiR:8AsgzRsUuFoGZ2A66UVPaA==:P9R/0WsBLce7Sw==','?','#2563EB','percentage',25.0000,1,1,'abmiti:v1:EH5I8rBUvihSIOO1:8zT0o0THOBq6VXwUNbIzZg==:f7LNvMRGWBFH4NCN2KgWgidauO7oD6RYj+lMcff/ByD4R/4GpnBX'),
('c4457657-63ff-4578-80d6-d99838f2b7af','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:gFil/knsZdMtQtCu:nFpTQhZIRiqKBmF95H+skQ==:mEmOOywp/rVKS+/SFy1tng==','?','#18ec58','fixed',5000.0000,7,1,'abmiti:v1:lbm3vVjw0IPS/WUt:SVBfA8hmCRGICSn/0KxoEA==:L/n6FLfTpJZWTOiZIWAc'),
('d6f8cb1b-8023-4e6d-ac0b-665d2c31d912','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:u25Swq+VAyb97p7m:EhyDxzWVP90Xn6W2nSDnSQ==:r8JN0b5jMON1f/Mx0UQ=','?️','#0F766E','percentage',5.0000,4,1,'abmiti:v1:5eo33eUkTn0S41+s:DjediCMnI5dysTiom/LPbw==:PZ8U0rMn/luCt/DkE6k='),
('dea0e0e4-f428-4358-b7aa-1a621e1c99da','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:KRyMq0Gq3OvgwLf+:LnupcHypXXr507l63deuuQ==:MeFamdvS8cR8n5mSnA==','?','#DB2777','percentage',10.0000,2,1,'abmiti:v1:KfpHTGuMt6AiOzqz:TkQU0QSWK/hjISsGUEBe3Q==:gi2dhqTwtXTem2taiZtS21vaBIFTP+n0eu4WMhdAOAJyvGE='),
('ed4a900c-1190-452a-82cc-e6b85ad2d945','e21976a6-c966-454f-bdaf-b952885de6e2','abmiti:v1:RRJOtXrXJ3u++XKF:QzRv5ulET/afsgwNo3tDQw==:y9QSANgG80TyWju0nHnwQjtDmQ==','?','#D4973E','percentage',5.0000,3,1,'abmiti:v1:V29wl3b6kz0K58df:7WB1p+ELGY7QanUJaG0l9w==:JflZVUtmQbtBv2H6QVyIaDqxH1J0tIWYxaEE'),
('f3e23983-a0c1-4626-b16b-e85ed8cb20dd','6578c3f4-7edf-4680-8da2-0f9ffdf2f572','abmiti:v1:2Xlow+x2jzbSmn6c:QpXiu2ydcneAk4SFkpHt7Q==:DFPU5X5R/rzDlOt4lSTc','?','#0c800a','fixed',5000.0000,6,0,'abmiti:v1:Z4JgCfsRfbFkrqSG:fBbKRpsCYe97+4Z549qUtA==:bYkzaqdNn3N7/cuQTY4wwgh7vqnrKEREQw==');

/*Table structure for table `budget_sub_items` */

DROP TABLE IF EXISTS `budget_sub_items`;

CREATE TABLE `budget_sub_items` (
  `id` varchar(36) NOT NULL,
  `budget_line_id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `expected_amount` decimal(15,2) NOT NULL,
  `note` text,
  PRIMARY KEY (`id`),
  KEY `fk_budget_sub_items_line` (`budget_line_id`),
  CONSTRAINT `fk_budget_sub_items_line` FOREIGN KEY (`budget_line_id`) REFERENCES `budget_lines` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `budget_sub_items` */

insert  into `budget_sub_items`(`id`,`budget_line_id`,`name`,`expected_amount`,`note`) values 
('05ba87d7-6158-47b5-b320-027a6dabb3b2','c4457657-63ff-4578-80d6-d99838f2b7af','abmiti:v1:pXVZ+2K+xeJKmy1U:V0ncD76iyNFsqTlNrq7T/g==:UrsrtmVDdET4RXsj+sF5ab6o058=',2000.00,NULL),
('1d8606c4-5779-472d-bf80-6cf9efc4f055','afe4c906-232f-4870-ae82-1c6f96e064c4','abmiti:v1:s3b1+vmPyySVlzxX:4tAHHP3/bCZ4MGF6RHxjvw==:JzB6HYuX4sgw',0.00,NULL),
('1e28c731-851b-4b86-9258-6c218611c5ab','f3e23983-a0c1-4626-b16b-e85ed8cb20dd','abmiti:v1:R6/vDKVqWGxu7OpS:AxZVTOPtky1OhWRvCW6yFw==:ca6qbeh6lxeshixvNg==',5000.00,NULL),
('1ef07913-0325-4082-8be3-eaa74fd733fe','afe4c906-232f-4870-ae82-1c6f96e064c4','abmiti:v1:wUN0ntC3em9hviwO:3DXiS6D/93195yFiHPyE3A==:McIcMikzzIwwGscafWeJ1Q==',0.00,NULL),
('4d396bd0-bba7-48b8-9a89-f75235e2269b','afe4c906-232f-4870-ae82-1c6f96e064c4','abmiti:v1:CuK7tGvudJze33P+:v01J30LFSMdFEvJksN87KQ==:0QWz/SpOmaM=',0.00,NULL),
('5320cb3f-8580-4ad6-8981-dd1f41c7f2b2','3bcd65fc-45fb-4f4f-afda-93118b59de70','abmiti:v1:8Bk2aOxl+xMb5RYL:P6jrHGrqBSH20AXyMhG8eA==:dmki7RZAzfS9',0.00,NULL),
('85907baa-f631-4358-9aac-647b8e5f0b44','3bcd65fc-45fb-4f4f-afda-93118b59de70','abmiti:v1:Z7BWMQqemkSqknxQ:09loBvx7MvanZazyI/PnbQ==:O6MhWp7zBmCbAkHA20Ms5Q==',0.00,NULL),
('917f1043-9cc2-4b39-9b88-efb667473a73','c4457657-63ff-4578-80d6-d99838f2b7af','abmiti:v1:7D0Pzfz7Yg+9ZuWn:ufh+Uv4Nb1DCZUsul0suzw==:mlhHGdBBIwSnUY5F4odoGHe3vlLdfA==',3000.00,NULL),
('a6b1f172-e2a3-4020-8aa6-1834e9366421','3bcd65fc-45fb-4f4f-afda-93118b59de70','abmiti:v1:auEEfLvl0M4dHlEu:ldEdfh/LODmHYtMdqo4prw==:tiC9sfSCe60c',0.00,NULL),
('ae45b6ce-212c-4808-af95-dc73176b0ff5','3bcd65fc-45fb-4f4f-afda-93118b59de70','abmiti:v1:dXg3oEKGT6tJ/Uwu:kpig6Uzsc979BMs33Wor5A==:MrpvxPwogtU=',0.00,NULL),
('b3c7ca8a-086b-4f5c-8c19-c7c156b4bfc8','afe4c906-232f-4870-ae82-1c6f96e064c4','abmiti:v1:E+PJdjDOo5fWCbWT:5xCmDF/CoHorVPgQnw78Jg==:1oesgWQ3CuZE034=',0.00,NULL),
('d0b2a090-7d16-47b6-9a45-96009c2e6104','3bcd65fc-45fb-4f4f-afda-93118b59de70','abmiti:v1:TTC+6Gpw6eMTOE+l:Ll1hdVZ4c5TXaqM1cYwa/Q==:03n+RaQw6dxf22w=',0.00,NULL),
('e5b52d1a-8044-407d-9196-13cf96cd3b4c','afe4c906-232f-4870-ae82-1c6f96e064c4','abmiti:v1:cHs2/mxUD8mRpjRr:YdVmxSq05NUqof2l1fsobw==:kmH4TdNNS0T4',0.00,NULL);

/*Table structure for table `budgets` */

DROP TABLE IF EXISTS `budgets`;

CREATE TABLE `budgets` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `month` tinyint unsigned NOT NULL,
  `year` smallint unsigned NOT NULL,
  `total_income` decimal(15,2) NOT NULL DEFAULT '0.00',
  `is_template` tinyint(1) NOT NULL DEFAULT '0',
  `template_name` text,
  `notes` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_month_year_template` (`user_id`,`month`,`year`,`is_template`),
  CONSTRAINT `fk_budgets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `budgets` */

insert  into `budgets`(`id`,`user_id`,`month`,`year`,`total_income`,`is_template`,`template_name`,`notes`,`created_at`,`updated_at`) values 
('6578c3f4-7edf-4680-8da2-0f9ffdf2f572','6368a950-3ef1-45f1-83ca-5215558fc329',12,2026,40000.00,0,'abmiti:v1:WeKrzaastvzRi3lF:XqS61HnivlxB++RxwjppVQ==:LCV4W6+URDLiMeeNhErKwhD78MyxPXCcj/CH',NULL,'2026-12-13 16:31:49','2026-12-13 16:33:59'),
('e21976a6-c966-454f-bdaf-b952885de6e2','6368a950-3ef1-45f1-83ca-5215558fc329',11,2026,0.00,0,'abmiti:v1:azPNEJUfkknX9uAU:19mTAxZmRknQPsSlAbINAQ==:PlXAPNailaveHpcvNA18m4F1PWUqmLnoddde',NULL,'2026-12-13 16:30:32','2026-12-13 16:30:32');

/*Table structure for table `categories` */

DROP TABLE IF EXISTS `categories`;

CREATE TABLE `categories` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `name_lookup_hash` char(64) DEFAULT NULL,
  `icon` varchar(20) NOT NULL DEFAULT 0xF09F93A6,
  `color` varchar(20) NOT NULL DEFAULT '#c2552a',
  `type` enum('income','expense','savings','investment','payable','receivable') NOT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_category_hash` (`user_id`,`name_lookup_hash`,`type`),
  KEY `idx_cat_user_type` (`user_id`,`type`),
  CONSTRAINT `fk_categories_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `categories` */

insert  into `categories`(`id`,`user_id`,`name`,`name_lookup_hash`,`icon`,`color`,`type`,`is_default`,`created_at`) values 
('104a60d4-d525-42f9-8d10-ada91f5a67b8','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:49vs9ly4RoXMqOFq:5jVwusQEN23ikle/m0pOQw==:/5j5gg==','561c105bcc4e2983dbdd57909ff11871a811b2913b73a539f89690fc2bfd08cd','?','#9b59b6','income',1,'2026-12-13 16:30:32'),
('10cbad32-f14b-44ec-9044-1c893cd8b23d','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:v3zbEDsUdTUBH9n9:PNCwd6CHpwqspZzvR95lUA==:Ymu4x8lzmvYGBoT9','fb32b0005987c86c0523c1386f04ae9669b1b07d5f62554a85aa322dcb7ca7c1','?','#27ae60','savings',1,'2026-12-13 16:30:32'),
('18377e82-a784-49eb-9361-3e1c358f8899','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:UoxX/qA359cKwZb2:EEBh7g+7f2djNVSPNcjgtQ==:cXupotkCeywZj2Af','0895d973428aec3c2708ac06b7c15239eb5a9973ac0545e28ddb740a8c2c4bbe','?','#37474F','expense',0,'2026-12-13 17:08:37'),
('203f18b3-3dba-4583-8744-9a85fddcc21f','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:/LDd2AaseFLX59Ng:k4bY4IysZrpvBV807YkiuQ==:Nv3mA1b1JUI=','dce7afa72c8b9a6a88ad0da663b453cfc0d2dc58790ce8a8082a84a76391a015','?️','#e91e63','expense',1,'2026-12-13 16:30:32'),
('233116a2-c68b-4285-8b8d-b499456cce66','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:9zGDWqkxV+7yQzq0:dV23va27IulkTLF96IyLQw==:ORzpINEa5q1f','0aaa5e22b57b93b1b9aa63a89499734fe4b097ed89e6ceec2f193528b33140cf','?','#8e44ad','expense',1,'2026-12-13 16:30:32'),
('67e5872e-2dfb-447a-9c77-142ec81b60dc','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:Aamg8TwfMSVefjsf:UZrAhkmAGbvJkaN8ybekdQ==:SccKqQIRmA==','5d480beae01d5b06a1a07f8b65baf1694109f87114d83dcd0f762cdfa8ff6349','?','#3498db','expense',0,'2026-12-13 16:55:20'),
('6b1b265b-978b-46fe-9934-b642a274cce0','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:qAbCi8+j0n4tP+Iz:eIjhoxLioMDyzSIy3wH1Lw==:0KEb4y0F','e66cee63c5d6bb2e97e318d66393f2525d6176682505b66122e0016b43cfc2dc','✈️','#1abc9c','expense',1,'2026-12-13 16:30:32'),
('6c8203c0-3b28-4fdd-bd7c-8b530f11e500','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:c4Hop/4jQyozb0HE:VHG7UglFVTDW3Dfz2X7x4Q==:SSk+PsNo','257dc8840cb518531d081e66c98627bd9353d7dcecced930d5f795ac43d9c1ef','?','#4a7c59','income',1,'2026-12-13 16:30:31'),
('745f3d45-067d-4d01-947e-cda424f0b9a3','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:Y03RT3olChLlaplE:zEIRo4UZPrqCu0ndbxYlRQ==:omo6JTR5ger9','99254750294798250b89fafe8b4d6dc31106c32c225d9777ac93a7d513021ee5','?','#2980b9','expense',1,'2026-12-13 16:30:32'),
('86465151-ee3c-4856-873d-36076afb53b2','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:YIu2h6Fo4w6fizRo:n+fA2COLffvAoTd5jIDINw==:paZ0fCFBYzS0','f84ebe6f43dc2f72226cce1d05a8bdb0f56e8239f6328fc7b1065e3d07098a3a','?','#2a6dc2','income',1,'2026-12-13 16:30:32'),
('99c25dee-66ed-4bb6-ad9a-b15abe0f68ed','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:9lckMBNqrb1tuQH9:LNNsGBFY97fkbJZ0p40Heg==:da1jwO7KsW9rWnaNNQ==','7517bf89ba7463fe3406a630096c0e5a8b653ae78304c3f4eefea29c907f8f4b','?','#e67e22','savings',1,'2026-12-13 16:30:32'),
('af4b7a97-a373-414e-90f9-d61460b662d1','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:Ge3llYDRCKCHOt2H:BlwK8XUlRg2Z+dQv7IVAyA==:Foy4aNBc','f3030d4b76448ba4af12c6a5b85f2ea28d63dd2b7fe2da111a2da5215b34181b','?','#e74c3c','expense',1,'2026-12-13 16:30:32'),
('b0be0c67-5088-433a-8546-ea525bb4b599','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:OUDC58msefZFsTNI:OkulSZYqZg0I5uVBCM2SAA==:wirOTLLXhrI=','2048e9ac2548e4e22eccf66dfa4f1127a0b85243a5bf07f1bcd6899d058f2638','?','#d4973e','income',1,'2026-12-13 16:30:32'),
('b72445bc-c4f9-4cd7-b9a3-3959a54f8174','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:c8ZcmwwhdepSB1NN:2ovcs24h9omOb1E1pSwB4Q==:e8zEIQ==','64cc01353f4e8e882bd98d28cb2b69c0ae1bdfe2d8226a06d0d846e72fd3e0ff','?','#e67e22','expense',1,'2026-12-13 16:30:32'),
('b8bceff5-5d7d-469f-8bdd-1fda72f96559','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:YDco7GDNeyFUZyE5:CcY9+Ml+Qw1WNoe/l0f2rw==:t+6wtbx+sw==','c83b6c285feac7f06d6e26391bfc152bf0a9de6d0de161a186012de2b183eb86','?','#f39c12','expense',1,'2026-12-13 16:30:32'),
('bb0dd9f8-222f-492c-ae1b-1e0d66c25cf6','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:zQNukebJYjDWcCoO:5lETjJDhghyD6j/X0rdVhg==:dcz0IA==','aca96aa8d0f1eae157cfca778a933f7d3cd9529927633e852a3babd526a64058','?','#c0392b','expense',1,'2026-12-13 16:30:32'),
('bc7445ae-4117-46b5-947f-05f2b9c5f813','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:bY4/HYYm+X1Ulpfx:WK0NCYFHUoH9x6Bsk/Rmug==:ogas32XeIi8Tolbh','e51fea2b680a1038300d63476b903f88dfe7ceac7892f4b8b23465b0a6b8602a','?','#f39c12','payable',1,'2026-12-13 16:30:32'),
('bdb581fe-a215-41a8-99b4-02c64f621716','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:ywx469Xv7cKlzT/R:OUCKwhO+74dkK50cupE/Gw==:n6Zz/7k=','b5691d308824002b8a5a1a7f493e265d5d53e7648a778d06ab9a1f0f323f1fed','?','#7f8c8d','income',1,'2026-12-13 16:30:32'),
('c7443af2-8885-4152-8246-a351042bd854','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:lwxpwO9fLkeg2OPC:MIh7eT9Lm3hdns23UPZcZA==:genqbYHyeeawihr8wK9bfA==','532878885af10bb0986d943bd66d7e42947351d20ccb5d41528409a1c06b0874','?','#9b59b6','receivable',1,'2026-12-13 16:30:32'),
('cc06ed4a-46f4-4b9f-a358-a402c9240c36','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:kXVXlXAZ3zV8z/Ec:0OLmVhlv1jFRf2selH/Mug==:GroGq55OAFL+LM6J','e351dade0bcdf4decc715a8a37fa6b0ef1fbddc2472be33b48d7325b410c27af','?','#e74c3c','payable',1,'2026-12-13 16:30:32'),
('d15b1c6e-cf6b-4018-add2-4acd5fc2ff87','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:DSILW/yvQRmH4z5A:ve5PkIIzR9dbrCJ3qbLprw==:Pt1A5gEE6qAD06NkxN5u','5d12099d8cdedbc165a38e43e036fb229cae00decf99f9a1182d91841e06954f','?','#6A1B9A','expense',0,'2026-12-13 17:09:22'),
('d4acb02a-b5a5-48a7-99da-adf30bc9eb15','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:M7mujJV4RO4TApmD:eRupsnkj53EP5t33GnHb7w==:v485d1pc/1aprS5KnoGTtQq4','5376f9d59d04c43e7dc1e5c7ec5e2b7e6c1f7605c45d04d397af158a90a2279e','?','#3498db','receivable',1,'2026-12-13 16:30:32'),
('e02bdbdd-8bdd-431d-9828-1e01e3cbc38b','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:0xUZ5TkjU9IaRAoy:7x+0mPUwQxFl8fRgrTwfbQ==:UkbS1JU0LqWyYmkl1A==','17f7b356292cb536f1abd58d26b69f950ee9d26d7f4edac4779e56515e6015b1','?','#16a085','expense',1,'2026-12-13 16:30:32'),
('e3504c7f-b5cb-48fd-9566-d95fc700ea24','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:XQjNDSA+ATyVHsEi:/Pis3HwuyH+iOB4jU8xaXw==:HhDRrsxS3YF+GqRFcTY=','8a462a4e030784b2cf3640d59cae089225dacaf2afc711a44399c6433b6ecb52','?','#f1c40f','savings',1,'2026-12-13 16:30:32'),
('e8745e58-5f83-437c-b986-c097c9cfce98','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:KXCOipyMI7CuD54s:oThutEkwpX1twda3bG+nJg==:3UYbc8VirDRxyiXkoA==','4e31ae80ecb9ae19c368f2a439fff1bde2e839d932966e929342ad502ffee31c','?','#95a5a6','payable',1,'2026-12-13 16:30:32'),
('eb59f6c6-588d-4544-bd4e-8099f211eee1','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:DpLXKWooNqoI8SAU:0uw1BNUo78d3RFx8ty1V1w==:QxP/YWTFOCUu5HJiiMcT','98ba15a35ed6a7486dec5cbc13b0c8d6e0d5fb06b9671c2b18272df6176d36fd','?','#27ae60','receivable',1,'2026-12-13 16:30:32'),
('f17ec2a9-7490-44fb-9960-db9025ee8c19','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:IgP7gOs8cc7sSprS:G7Gr6ygjCh7tK+0N5sR6vA==:vD8b73c=','b5691d308824002b8a5a1a7f493e265d5d53e7648a778d06ab9a1f0f323f1fed','?','#95a5a6','expense',1,'2026-12-13 16:30:32'),
('f6d6bc42-ea37-4d8a-860f-b722294c291c','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:O5UmxPWm+tpUOEZQ:c/EST6huiKOUsNcHMEKapw==:v1QUyQ==','d12e41ca558f07e5e98a22d47b0581532950481b1cb356203072180699f034e1','?','#c2552a','expense',1,'2026-12-13 16:30:32');

/*Table structure for table `contact_messages` */

DROP TABLE IF EXISTS `contact_messages`;

CREATE TABLE `contact_messages` (
  `id` varchar(36) NOT NULL,
  `name` varchar(120) NOT NULL,
  `email` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `is_resolved` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `contact_messages` */

/*Table structure for table `entries` */

DROP TABLE IF EXISTS `entries`;

CREATE TABLE `entries` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `type` enum('income','expense','savings','investment','payable','receivable') NOT NULL,
  `amount` decimal(15,2) NOT NULL,
  `note` text NOT NULL,
  `category_id` varchar(36) NOT NULL,
  `source` enum('bank','bkash','nagad','cash','card','other') NOT NULL DEFAULT 'cash',
  `account_id` varchar(36) DEFAULT NULL,
  `sector` text NOT NULL,
  `date` date NOT NULL,
  `parsed_from_sms` tinyint(1) NOT NULL DEFAULT '0',
  `raw_sms` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `payable_id` varchar(36) DEFAULT NULL,
  `receivable_id` varchar(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_entries_user_date` (`user_id`,`date` DESC),
  KEY `idx_entries_user_type_date` (`user_id`,`type`,`date` DESC),
  KEY `idx_entries_user_category` (`user_id`,`category_id`),
  KEY `fk_entries_category` (`category_id`),
  KEY `fk_entries_account` (`account_id`),
  KEY `idx_entries_payable` (`payable_id`),
  KEY `idx_entries_receivable` (`receivable_id`),
  CONSTRAINT `fk_entries_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_entries_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`),
  CONSTRAINT `fk_entries_payable` FOREIGN KEY (`payable_id`) REFERENCES `payables` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_entries_receivable` FOREIGN KEY (`receivable_id`) REFERENCES `receivables` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_entries_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `entries` */

insert  into `entries`(`id`,`user_id`,`type`,`amount`,`note`,`category_id`,`source`,`account_id`,`sector`,`date`,`parsed_from_sms`,`raw_sms`,`created_at`,`updated_at`,`payable_id`,`receivable_id`) values 
('0f46017a-ff4c-45c9-a2e0-98b8c2c4b276','6368a950-3ef1-45f1-83ca-5215558fc329','expense',4000.00,'abmiti:v1:k+AibJMFayaluN+V:e7BmjAGf2hQHWqJkEJGwgQ==:dIcG0PEU881l','b72445bc-c4f9-4cd7-b9a3-3959a54f8174','cash',NULL,'abmiti:v1:b5Bdr8S7knlvDywF:kyCGbsiBzr6r7bZcXu2Mlg==:','2026-12-09',0,NULL,'2026-12-13 17:07:41','2026-12-13 17:07:41',NULL,NULL),
('0ff0ea14-9035-46ad-9f36-64eb36d77fcd','6368a950-3ef1-45f1-83ca-5215558fc329','expense',1000.00,'abmiti:v1:pJMPTw+ER+WozAB6:6Ye0mlM8wbA82qIpHBAB4g==:x0+yBnyBy/o6OlBK','203f18b3-3dba-4583-8744-9a85fddcc21f','cash',NULL,'abmiti:v1:SkOqoomTz0iwYab6:Xrmu4qpU80lmXCaqJZ7ILw==:','2026-12-10',0,NULL,'2026-12-13 17:08:45','2026-12-13 17:08:45',NULL,NULL),
('17901c95-9325-4efb-a852-b1a17b2edd42','6368a950-3ef1-45f1-83ca-5215558fc329','expense',1000.00,'abmiti:v1:9v83eyZl50Ru22/F:Yp6vZ8FiDPo6teMq2q/ntA==:89Lfv3sRAQs=','bb0dd9f8-222f-492c-ae1b-1e0d66c25cf6','bank',NULL,'','2026-12-09',0,NULL,'2026-12-13 16:44:04','2026-12-13 16:44:04','3fa03617-002a-4ac8-b09e-6fa3f37d3af4',NULL),
('57941a76-30c5-43fa-8981-7c94ab5be448','6368a950-3ef1-45f1-83ca-5215558fc329','expense',1200.00,'abmiti:v1:QPsONdq9chI6H0XT:6fCcsKwmhgny4quKQZby9g==:nEHaqVoAFur5B12Z/MHn0A==','b8bceff5-5d7d-469f-8bdd-1fda72f96559','bkash',NULL,'abmiti:v1:zAdPLrLrHi9G2W+S:bZYhuJkIhe1tOBI9I4oSFw==:','2026-12-10',0,NULL,'2026-12-13 16:45:06','2026-12-13 16:45:06',NULL,NULL),
('6df58874-c963-4259-bddc-5df07c5d9307','6368a950-3ef1-45f1-83ca-5215558fc329','expense',300.00,'abmiti:v1:ZJnisnpvF3B2Myqm:M6F93BSs0gP1k8QaPYVdBA==:um/iMBGlPsP7V40=','b8bceff5-5d7d-469f-8bdd-1fda72f96559','bkash',NULL,'abmiti:v1:BwIbgwij1ZiiETv1:vVR1b87ymnmhOeiGa4SGWw==:','2026-12-11',0,NULL,'2026-12-13 17:09:44','2026-12-13 17:09:44',NULL,NULL),
('7f22b0bb-a092-4d69-8c79-a5c9fd0b8184','6368a950-3ef1-45f1-83ca-5215558fc329','expense',5000.00,'abmiti:v1:U3YQFRxDlAGc3/R1:gkw7UzKRd53AMsemdCqnpA==:d6KHt20hNRLmAACKcw==','67e5872e-2dfb-447a-9c77-142ec81b60dc','bank',NULL,'abmiti:v1:E8OgyWOmaroRS7vQ:JI3QLlUxTyNFzXE5915fPw==:','2026-12-10',0,NULL,'2026-12-13 16:57:42','2026-12-13 16:58:37',NULL,NULL),
('960d6d14-b71d-4536-a882-552326e74bf2','6368a950-3ef1-45f1-83ca-5215558fc329','expense',500.00,'abmiti:v1:y08OOGpralqcwbis:FzJl2AaMq0K+dG6pycHvoQ==:FsVGBOXaunDC','f6d6bc42-ea37-4d8a-860f-b722294c291c','bkash',NULL,'abmiti:v1:9KreJ8YrGjeqOLhO:5KGzdhOWHk/beCLv1ChhGg==:','2026-12-12',0,NULL,'2026-12-13 16:47:52','2026-12-13 16:47:52',NULL,NULL),
('b33f4ede-160f-414c-ac16-5926119d367e','6368a950-3ef1-45f1-83ca-5215558fc329','expense',3000.00,'abmiti:v1:ugxlST/hfuboWS05:GAJpPjQkr6o4C+iG60nyyg==:tzQw9dh34tCAnn0N1CXTK/kI0gI=','af4b7a97-a373-414e-90f9-d61460b662d1','cash',NULL,'abmiti:v1:kM875rhEWxloNgMJ:Q+13QAtXTtxsdhF7LvVuRg==:','2026-12-12',0,NULL,'2026-12-13 17:04:28','2026-12-13 17:04:52',NULL,NULL),
('b49a4dd5-66e2-487f-9b1c-57f55823f7e4','6368a950-3ef1-45f1-83ca-5215558fc329','income',51667.00,'abmiti:v1:KCdPXv6wdGvP1puD:Q+t201HThl52lsB6Ki/g0w==:m7romjMDlpBbQfqspSA=','6c8203c0-3b28-4fdd-bd7c-8b530f11e500','bank',NULL,'abmiti:v1:VXiQKXOW2bPyIB4B:ZEkXqzJXrIlwX+P7+Ce4vA==:','2026-12-09',1,'abmiti:v1:nkbl90icL0IEFFRL:9mFTEVdU/filkODoFFBcVg==:NKguZcM6HkIKYwEOqY+skV1lP2Th1XBgzCKM30fBF8RSc62/BMukUOaNMjR7yKjjpK/hxtUk8EUYHWUqFZO9lRCOoE8tFluTW8PjG027jxMg+DgOyn4347BG7vlrUa1o5w==','2026-12-13 16:31:34','2026-12-13 16:31:34',NULL,NULL),
('b68e4eb2-8c6d-4050-b5a6-6a0eee4edb74','6368a950-3ef1-45f1-83ca-5215558fc329','expense',5000.00,'abmiti:v1:q37xYOKslYrN8EjO:oXwLaSfNMs5I0WUS+0Rjnw==:Meqqqg+Sv0km','f6d6bc42-ea37-4d8a-860f-b722294c291c','nagad',NULL,'abmiti:v1:Sj7myT7L4Tyqo84d:VxtV4Jvwn50bjX6/IhDaiA==:','2026-12-12',0,NULL,'2026-12-13 16:49:56','2026-12-13 16:49:56',NULL,NULL);

/*Table structure for table `journal_entries` */

DROP TABLE IF EXISTS `journal_entries`;

CREATE TABLE `journal_entries` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `entry_date` date NOT NULL,
  `posted_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `description` text NOT NULL,
  `status` enum('POSTED','VOID') NOT NULL DEFAULT 'POSTED',
  `source_type` enum('MANUAL','SMS','SCREENSHOT','IMPORT','MIGRATION','SYSTEM') NOT NULL,
  `source_event_id` varchar(36) DEFAULT NULL,
  `reverses_entry_id` varchar(36) DEFAULT NULL,
  `transfer_group_id` varchar(36) DEFAULT NULL,
  `idempotency_key` varchar(128) NOT NULL,
  `period_id` varchar(36) DEFAULT NULL,
  `created_by` varchar(36) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_journal_entries_user_idem` (`user_id`,`idempotency_key`),
  KEY `idx_journal_entries_date_status` (`user_id`,`entry_date`,`status`),
  KEY `idx_journal_entries_transfer_grp` (`user_id`,`transfer_group_id`),
  KEY `idx_journal_entries_reverses` (`user_id`,`reverses_entry_id`),
  CONSTRAINT `fk_journal_entries_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `journal_entries` */

insert  into `journal_entries`(`id`,`user_id`,`entry_date`,`posted_at`,`description`,`status`,`source_type`,`source_event_id`,`reverses_entry_id`,`transfer_group_id`,`idempotency_key`,`period_id`,`created_by`) values 
('0548a07b-ac35-474a-a1e4-426fe5a811b1','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-11','2026-12-13 11:46:19','Reversal of [Mobile Bill]: Entry updated','POSTED','MANUAL',NULL,'af34a3a4-051a-4c8f-856d-1c9d94dd3ea3',NULL,'reverse:af34a3a4-051a-4c8f-856d-1c9d94dd3ea3',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('0cfb01ab-cca1-4016-9d04-317ade74ef94','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-09','2026-12-13 10:44:04','All paid','POSTED','MANUAL',NULL,NULL,NULL,'entry:17901c95-9325-4efb-a852-b1a17b2edd42',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('1560c995-67b1-49ab-a4ef-6eeda2f688d2','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-13','2026-12-13 10:57:42','Brac Bank DPS','POSTED','MANUAL',NULL,NULL,NULL,'entry:7f22b0bb-a092-4d69-8c79-a5c9fd0b8184',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('1a1dabd5-6406-4fd4-82e9-ba70cc7314e0','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 10:45:06','Electricity Bill','POSTED','MANUAL',NULL,NULL,NULL,'entry:57941a76-30c5-43fa-8981-7c94ab5be448',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('396139cb-4527-4582-8510-cee35380e4a8','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-13','2026-12-13 10:58:38','Reversal of [Brac Bank DPS]: Entry updated','POSTED','MANUAL',NULL,'1560c995-67b1-49ab-a4ef-6eeda2f688d2',NULL,'reverse:1560c995-67b1-49ab-a4ef-6eeda2f688d2',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('4c42a918-df67-4981-bc30-2280ab832f30','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 11:46:19','Reversal of [Wifi bill]: Entry updated','POSTED','MANUAL',NULL,'d380897c-8306-4dda-ba02-9a91c0e55a19',NULL,'reverse:d380897c-8306-4dda-ba02-9a91c0e55a19',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('4e65ffae-ae7a-470a-b262-fcda39bc4440','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 10:48:51','DPS and Backup','POSTED','MANUAL',NULL,NULL,NULL,'transfer:1797158931030:lub1kg',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('52816264-568a-4518-97db-0b94348bb1eb','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 10:58:38','Brac Bank DPS','POSTED','MANUAL',NULL,NULL,NULL,'entry:7f22b0bb-a092-4d69-8c79-a5c9fd0b8184:v1',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('68841dd3-39a8-45fd-abac-cdf91d4fbe8a','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 11:04:52','Reversal of [Wife Medical expense]: Entry updated','POSTED','MANUAL',NULL,'85b7c855-3150-412a-be81-07d4fad25248',NULL,'reverse:85b7c855-3150-412a-be81-07d4fad25248',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('72eaab7c-85f2-4dd3-b2fe-cc986a466184','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 10:48:51','Transfer fee (Bank Asia)','POSTED','MANUAL',NULL,NULL,NULL,'transfer:1797158931030:lub1kg:fee',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('738a6303-5ffa-43f9-99f1-3a45534283b9','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 11:08:46','Wise Expense','POSTED','MANUAL',NULL,NULL,NULL,'entry:0ff0ea14-9035-46ad-9f36-64eb36d77fcd',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('81514a0d-99ae-443d-9f7c-f1b730ad8a1b','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 11:46:19','Wifi bill','POSTED','MANUAL',NULL,NULL,NULL,'entry:960d6d14-b71d-4536-a882-552326e74bf2:v1',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('85b7c855-3150-412a-be81-07d4fad25248','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 11:04:28','Wife Medical expense','POSTED','MANUAL',NULL,NULL,NULL,'entry:b33f4ede-160f-414c-ac16-5926119d367e',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('96b78097-7457-4131-9fcf-6036781a012e','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-09','2026-12-13 10:31:35','Monthly Salary','POSTED','SMS',NULL,NULL,NULL,'entry:b49a4dd5-66e2-487f-9b1c-57f55823f7e4',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('a863b47e-5772-416b-b5d5-0a2693e71de4','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-09','2026-12-13 11:07:42','Groceries','POSTED','MANUAL',NULL,NULL,NULL,'entry:0f46017a-ff4c-45c9-a2e0-98b8c2c4b276',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('af34a3a4-051a-4c8f-856d-1c9d94dd3ea3','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-11','2026-12-13 11:09:44','Mobile Bill','POSTED','MANUAL',NULL,NULL,NULL,'entry:6df58874-c963-4259-bddc-5df07c5d9307',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('b24f09bb-ea8e-44cb-8668-4890f0c53540','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-11','2026-12-13 11:46:19','Mobile Bill','POSTED','MANUAL',NULL,NULL,NULL,'entry:6df58874-c963-4259-bddc-5df07c5d9307:v1',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('b898e42a-b90f-43a9-b0bf-01648f98539f','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 11:46:19','Reversal of [Brac Bank DPS]: Entry updated','POSTED','MANUAL',NULL,'52816264-568a-4518-97db-0b94348bb1eb',NULL,'reverse:52816264-568a-4518-97db-0b94348bb1eb',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('bd3edd19-fed1-46bc-81a3-09e6f4271050','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 10:49:57','Groceries','POSTED','MANUAL',NULL,NULL,NULL,'entry:b68e4eb2-8c6d-4050-b5a6-6a0eee4edb74',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('c1b41832-0d49-482f-b1ec-665c4f463044','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-09','2026-12-13 11:46:18','Reversal of [All paid]: Entry updated','POSTED','MANUAL',NULL,'0cfb01ab-cca1-4016-9d04-317ade74ef94',NULL,'reverse:0cfb01ab-cca1-4016-9d04-317ade74ef94',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('d380897c-8306-4dda-ba02-9a91c0e55a19','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 10:47:53','Wifi bill','POSTED','MANUAL',NULL,NULL,NULL,'entry:960d6d14-b71d-4536-a882-552326e74bf2',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('ea72e0f6-bd97-4659-821d-3e4378fa5175','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-09','2026-12-13 11:46:19','All paid','POSTED','MANUAL',NULL,NULL,NULL,'entry:17901c95-9325-4efb-a852-b1a17b2edd42:v1',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('eca505bc-440f-4d98-a25b-7105ba1d0c5f','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-12','2026-12-13 11:04:53','Wife Medical expense','POSTED','MANUAL',NULL,NULL,NULL,'entry:b33f4ede-160f-414c-ac16-5926119d367e:v1',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329'),
('f6172d0b-82dc-4a08-abd6-b1d57850ae9a','6368a950-3ef1-45f1-83ca-5215558fc329','2026-12-10','2026-12-13 11:46:19','Brac Bank DPS','POSTED','MANUAL',NULL,NULL,NULL,'entry:7f22b0bb-a092-4d69-8c79-a5c9fd0b8184:v2',NULL,'6368a950-3ef1-45f1-83ca-5215558fc329');

/*Table structure for table `journal_lines` */

DROP TABLE IF EXISTS `journal_lines`;

CREATE TABLE `journal_lines` (
  `id` varchar(36) NOT NULL,
  `entry_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `account_id` varchar(36) NOT NULL,
  `entry_date` date NOT NULL,
  `debit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `credit` decimal(18,2) NOT NULL DEFAULT '0.00',
  `memo` text NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_journal_lines_account_date` (`user_id`,`account_id`,`entry_date`),
  KEY `idx_journal_lines_entry` (`entry_id`),
  KEY `fk_journal_lines_account` (`account_id`),
  CONSTRAINT `fk_journal_lines_account` FOREIGN KEY (`account_id`) REFERENCES `ledger_accounts` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_journal_lines_entry` FOREIGN KEY (`entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_journal_lines_one_side` CHECK ((((`debit` > 0) and (`credit` = 0)) or ((`credit` > 0) and (`debit` = 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `journal_lines` */

insert  into `journal_lines`(`id`,`entry_id`,`user_id`,`account_id`,`entry_date`,`debit`,`credit`,`memo`) values 
('06701611-af9e-404c-a378-0a20fb6af020','4c42a918-df67-4981-bc30-2280ab832f30','6368a950-3ef1-45f1-83ca-5215558fc329','11a1e533-5e57-44ca-b5a5-c3da23b2ae4a','2026-12-12',0.00,500.00,'Reversal: Wifi bill'),
('0d689512-8fbb-4de9-939c-6c48ede8feeb','1a1dabd5-6406-4fd4-82e9-ba70cc7314e0','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-10',0.00,1200.00,'Electricity Bill'),
('104d0d3e-9cf5-471f-956d-21cbe9f58ec2','96b78097-7457-4131-9fcf-6036781a012e','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-09',51667.00,0.00,'Monthly Salary'),
('184c33af-0015-47bc-bb32-dc1e293fc757','96b78097-7457-4131-9fcf-6036781a012e','6368a950-3ef1-45f1-83ca-5215558fc329','eb962c55-a7ed-48e1-a235-44827b25e4c2','2026-12-09',0.00,51667.00,'Monthly Salary'),
('1c50f9b1-576d-4daf-92bc-dbfd1c37a0fa','81514a0d-99ae-443d-9f7c-f1b730ad8a1b','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-12',0.00,500.00,'Wifi bill'),
('25e931b0-cd86-40bb-a2c8-dbd982e5fbbd','1a1dabd5-6406-4fd4-82e9-ba70cc7314e0','6368a950-3ef1-45f1-83ca-5215558fc329','fbf44b19-d57f-452a-83f6-57f3cfa1b2ec','2026-12-10',1200.00,0.00,'Electricity Bill'),
('391202a2-6811-42c2-93b6-c21817454f04','68841dd3-39a8-45fd-abac-cdf91d4fbe8a','6368a950-3ef1-45f1-83ca-5215558fc329','d9ac457a-4454-4115-8d09-c8c61f1781c1','2026-12-12',0.00,2000.00,'Reversal: Wife Medical expense'),
('39c47281-3f14-4d49-a479-7ac07e30701c','a863b47e-5772-416b-b5d5-0a2693e71de4','6368a950-3ef1-45f1-83ca-5215558fc329','88cea15d-51f3-49bf-95f8-6b4eff4990d3','2026-12-09',0.00,4000.00,'Groceries'),
('3cfa3c16-d7f0-4086-a08e-421eb81e0704','0548a07b-ac35-474a-a1e4-426fe5a811b1','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-11',300.00,0.00,'Reversal: Mobile Bill'),
('4071ab03-3946-4455-b389-9a43a2ac5d6f','b898e42a-b90f-43a9-b0bf-01648f98539f','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-10',5000.00,0.00,'Reversal: Brac Bank DPS'),
('438ab007-4b5e-4f36-b748-bfcdc137ca7c','68841dd3-39a8-45fd-abac-cdf91d4fbe8a','6368a950-3ef1-45f1-83ca-5215558fc329','88cea15d-51f3-49bf-95f8-6b4eff4990d3','2026-12-12',2000.00,0.00,'Reversal: Wife Medical expense'),
('47d4fabc-d33b-476f-a528-cb013076cb8f','0cfb01ab-cca1-4016-9d04-317ade74ef94','6368a950-3ef1-45f1-83ca-5215558fc329','78798bbc-04d0-4e1c-9240-03b1989ce06e','2026-12-09',1000.00,0.00,'All paid'),
('498b410b-67fa-4b82-ac36-40b3d8643afb','52816264-568a-4518-97db-0b94348bb1eb','6368a950-3ef1-45f1-83ca-5215558fc329','dda92bef-4eb1-4eff-95e6-66064cfa624e','2026-12-10',5000.00,0.00,'Brac Bank DPS'),
('4d7992fb-f5e3-4731-b807-2a7c765b8852','72eaab7c-85f2-4dd3-b2fe-cc986a466184','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-10',0.00,10.00,'Transfer fee'),
('4e532b45-e2ea-4b1e-9c9c-f4a711784375','c1b41832-0d49-482f-b1ec-665c4f463044','6368a950-3ef1-45f1-83ca-5215558fc329','78798bbc-04d0-4e1c-9240-03b1989ce06e','2026-12-09',0.00,1000.00,'Reversal: All paid'),
('4f02ed44-8c89-40cd-98a2-fb06e8df9fc5','b898e42a-b90f-43a9-b0bf-01648f98539f','6368a950-3ef1-45f1-83ca-5215558fc329','dda92bef-4eb1-4eff-95e6-66064cfa624e','2026-12-10',0.00,5000.00,'Reversal: Brac Bank DPS'),
('5d730d3a-ba82-4607-90eb-b2b7051fdf1d','4c42a918-df67-4981-bc30-2280ab832f30','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-12',500.00,0.00,'Reversal: Wifi bill'),
('63a3eb00-98a6-46e4-a44b-84a6bba34bdc','b24f09bb-ea8e-44cb-8668-4890f0c53540','6368a950-3ef1-45f1-83ca-5215558fc329','7bcb250f-bfd6-46ec-91cd-0c8408745444','2026-12-11',300.00,0.00,'Mobile Bill'),
('65d8d27c-ac45-443a-9dac-b4b353d8019f','af34a3a4-051a-4c8f-856d-1c9d94dd3ea3','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-11',0.00,300.00,'Mobile Bill'),
('70c01fd5-6055-4c4c-95a6-9584f41c57c4','a863b47e-5772-416b-b5d5-0a2693e71de4','6368a950-3ef1-45f1-83ca-5215558fc329','d3881a2e-95f3-4265-81a0-6876d81462e3','2026-12-09',4000.00,0.00,'Groceries'),
('7d75a00b-f4f2-4b19-ba5d-045f93f22cb9','eca505bc-440f-4d98-a25b-7105ba1d0c5f','6368a950-3ef1-45f1-83ca-5215558fc329','d9ac457a-4454-4115-8d09-c8c61f1781c1','2026-12-12',3000.00,0.00,'Wife Medical expense'),
('84475f18-35c4-42ce-a866-7bda212ddf71','396139cb-4527-4582-8510-cee35380e4a8','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-13',5000.00,0.00,'Reversal: Brac Bank DPS'),
('8a7b5837-3a56-4991-8ad3-9d1127e5108b','85b7c855-3150-412a-be81-07d4fad25248','6368a950-3ef1-45f1-83ca-5215558fc329','88cea15d-51f3-49bf-95f8-6b4eff4990d3','2026-12-12',0.00,2000.00,'Wife Medical expense'),
('8b988cbe-89d7-4608-9ce0-99aaa05685e9','81514a0d-99ae-443d-9f7c-f1b730ad8a1b','6368a950-3ef1-45f1-83ca-5215558fc329','824816eb-eb4e-4468-9903-e77321e9683a','2026-12-12',500.00,0.00,'Wifi bill'),
('8f2f0bee-22f7-40dd-9148-803421d093b9','4e65ffae-ae7a-470a-b262-fcda39bc4440','6368a950-3ef1-45f1-83ca-5215558fc329','d9431b29-aaea-4478-8f2f-6416a5efdee5','2026-12-10',8000.00,0.00,'DPS and Backup'),
('8fb259e1-8c6e-4afe-ae4d-ab9bd145a668','738a6303-5ffa-43f9-99f1-3a45534283b9','6368a950-3ef1-45f1-83ca-5215558fc329','88cea15d-51f3-49bf-95f8-6b4eff4990d3','2026-12-10',0.00,1000.00,'Wise Expense'),
('985377e3-55fa-4500-b5c0-17320dc4ee3c','b24f09bb-ea8e-44cb-8668-4890f0c53540','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-11',0.00,300.00,'Mobile Bill'),
('a52fc134-3173-40e7-9344-81d3e8d90909','d380897c-8306-4dda-ba02-9a91c0e55a19','6368a950-3ef1-45f1-83ca-5215558fc329','11a1e533-5e57-44ca-b5a5-c3da23b2ae4a','2026-12-12',500.00,0.00,'Wifi bill'),
('a6fdb800-662f-488c-8106-570e01157b23','ea72e0f6-bd97-4659-821d-3e4378fa5175','6368a950-3ef1-45f1-83ca-5215558fc329','9e00d22f-92ec-427c-80c8-0e38773e0cf4','2026-12-09',1000.00,0.00,'All paid'),
('a778fb4e-9fe5-4315-839f-311cb9eb5633','d380897c-8306-4dda-ba02-9a91c0e55a19','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-12',0.00,500.00,'Wifi bill'),
('a81f65d4-0cfc-4099-889a-9febf42a7e22','1560c995-67b1-49ab-a4ef-6eeda2f688d2','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-13',0.00,5000.00,'Brac Bank DPS'),
('a9bf40c8-3e69-4dff-bdf0-e952af0dea40','f6172d0b-82dc-4a08-abd6-b1d57850ae9a','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-10',0.00,5000.00,'Brac Bank DPS'),
('ae7b5f56-ee89-4aca-bca9-4af642f1cdf9','bd3edd19-fed1-46bc-81a3-09e6f4271050','6368a950-3ef1-45f1-83ca-5215558fc329','c696eb1c-c280-4806-8be5-8c906df87400','2026-12-12',0.00,5000.00,'Groceries'),
('b42d2f7f-9ad4-4d25-a8d0-a094d739850e','f6172d0b-82dc-4a08-abd6-b1d57850ae9a','6368a950-3ef1-45f1-83ca-5215558fc329','bfa5daa8-8040-4fe2-bb57-ba33dd32f21e','2026-12-10',5000.00,0.00,'Brac Bank DPS'),
('bc4c1132-b292-4661-a059-0f57ed2d3e79','ea72e0f6-bd97-4659-821d-3e4378fa5175','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-09',0.00,1000.00,'All paid'),
('c123638e-55c2-4f7a-afc9-f8ab4989d413','0548a07b-ac35-474a-a1e4-426fe5a811b1','6368a950-3ef1-45f1-83ca-5215558fc329','fbf44b19-d57f-452a-83f6-57f3cfa1b2ec','2026-12-11',0.00,300.00,'Reversal: Mobile Bill'),
('c810000b-5598-456f-bf6e-54cef4cec4ef','4e65ffae-ae7a-470a-b262-fcda39bc4440','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-10',0.00,8000.00,'DPS and Backup'),
('c8b55ae2-48dc-40f6-9936-0e946f5ae92d','396139cb-4527-4582-8510-cee35380e4a8','6368a950-3ef1-45f1-83ca-5215558fc329','dda92bef-4eb1-4eff-95e6-66064cfa624e','2026-12-13',0.00,5000.00,'Reversal: Brac Bank DPS'),
('cab4c506-68c3-46ad-a4c2-b7a6486b2026','c1b41832-0d49-482f-b1ec-665c4f463044','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-09',1000.00,0.00,'Reversal: All paid'),
('d0d4e375-f44f-4f9d-9169-3802a3d657d8','bd3edd19-fed1-46bc-81a3-09e6f4271050','6368a950-3ef1-45f1-83ca-5215558fc329','11a1e533-5e57-44ca-b5a5-c3da23b2ae4a','2026-12-12',5000.00,0.00,'Groceries'),
('dac6bbb4-0a47-4ecf-a693-85b8c992cd0b','af34a3a4-051a-4c8f-856d-1c9d94dd3ea3','6368a950-3ef1-45f1-83ca-5215558fc329','fbf44b19-d57f-452a-83f6-57f3cfa1b2ec','2026-12-11',300.00,0.00,'Mobile Bill'),
('e0c3b196-38c6-4e88-aa53-8dcbdec40e1f','0cfb01ab-cca1-4016-9d04-317ade74ef94','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-09',0.00,1000.00,'All paid'),
('e1356af3-385f-42db-9e31-c629977a69c3','72eaab7c-85f2-4dd3-b2fe-cc986a466184','6368a950-3ef1-45f1-83ca-5215558fc329','ad3fa548-0493-4610-8aae-d3b0dff5fe95','2026-12-10',10.00,0.00,'Transfer fee'),
('ea09cd3d-4fb3-4441-84eb-f6b5e16ca8fc','85b7c855-3150-412a-be81-07d4fad25248','6368a950-3ef1-45f1-83ca-5215558fc329','d9ac457a-4454-4115-8d09-c8c61f1781c1','2026-12-12',2000.00,0.00,'Wife Medical expense'),
('eb9bc0b3-e107-48ed-970f-9c654ea9bfcc','738a6303-5ffa-43f9-99f1-3a45534283b9','6368a950-3ef1-45f1-83ca-5215558fc329','e56d770b-384b-4cfa-a9a3-d21bd47d1c6d','2026-12-10',1000.00,0.00,'Wise Expense'),
('efe2261f-e2a7-40f0-8d57-748ce2ada223','1560c995-67b1-49ab-a4ef-6eeda2f688d2','6368a950-3ef1-45f1-83ca-5215558fc329','dda92bef-4eb1-4eff-95e6-66064cfa624e','2026-12-13',5000.00,0.00,'Brac Bank DPS'),
('fa558436-afc9-40a9-9bb6-ece766b988ba','eca505bc-440f-4d98-a25b-7105ba1d0c5f','6368a950-3ef1-45f1-83ca-5215558fc329','88cea15d-51f3-49bf-95f8-6b4eff4990d3','2026-12-12',0.00,3000.00,'Wife Medical expense'),
('fdd23b8b-7265-4343-a1df-691318f00dd2','52816264-568a-4518-97db-0b94348bb1eb','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','2026-12-10',0.00,5000.00,'Brac Bank DPS');

/*Table structure for table `ledger_accounts` */

DROP TABLE IF EXISTS `ledger_accounts`;

CREATE TABLE `ledger_accounts` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `code` varchar(20) NOT NULL,
  `name` text NOT NULL,
  `type` enum('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE') NOT NULL,
  `parent_id` varchar(36) DEFAULT NULL,
  `normal_side` enum('DEBIT','CREDIT') NOT NULL,
  `is_system` tinyint(1) NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `currency` varchar(10) NOT NULL DEFAULT 'BDT',
  `meta` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ledger_accounts_user_code` (`user_id`,`code`),
  KEY `idx_ledger_accounts_user_type` (`user_id`,`type`,`is_active`),
  CONSTRAINT `fk_ledger_accounts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `ledger_accounts` */

insert  into `ledger_accounts`(`id`,`user_id`,`code`,`name`,`type`,`parent_id`,`normal_side`,`is_system`,`is_active`,`currency`,`meta`,`created_at`,`updated_at`) values 
('0df8a746-b65b-45a8-8995-89e9d423412a','6368a950-3ef1-45f1-83ca-5215558fc329','1900','Suspense / Unclassified','ASSET',NULL,'DEBIT',1,1,'BDT','{\"role\": \"SUSPENSE\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('11a1e533-5e57-44ca-b5a5-c3da23b2ae4a','6368a950-3ef1-45f1-83ca-5215558fc329','5010','Home & Living','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('2087925a-80ee-4e5d-b651-cf618548907f','6368a950-3ef1-45f1-83ca-5215558fc329','5080','Travel','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('479e0907-9db3-4b8f-9a1a-3e5d5bc0f977','6368a950-3ef1-45f1-83ca-5215558fc329','5070','Entertainment & Leisure','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('54a348c7-92ed-471e-84cc-afaf1b74cf65','6368a950-3ef1-45f1-83ca-5215558fc329','5090','Charity (Sadaqah)','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('5c144603-1444-4ec0-9e1f-328fe145d26f','6368a950-3ef1-45f1-83ca-5215558fc329','5030','Transport','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('5cc5e96a-8c54-4b9e-8775-69ed43e21481','6368a950-3ef1-45f1-83ca-5215558fc329','1400','Receivables','ASSET',NULL,'DEBIT',1,1,'BDT','{\"role\": \"RECEIVABLE\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('5ceaaf09-642e-4ad9-afd3-94bd3e97705f','6368a950-3ef1-45f1-83ca-5215558fc329','4020','Freelance Income','INCOME',NULL,'CREDIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('66c67b48-8c09-48a2-a2ae-969025f641c7','6368a950-3ef1-45f1-83ca-5215558fc329','5040','Education','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('78798bbc-04d0-4e1c-9240-03b1989ce06e','6368a950-3ef1-45f1-83ca-5215558fc329','2000','Payables','LIABILITY',NULL,'CREDIT',1,1,'BDT','{\"role\": \"PAYABLE\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('7bcb250f-bfd6-46ec-91cd-0c8408745444','6368a950-3ef1-45f1-83ca-5215558fc329','5200','Mobile Recharge','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('824816eb-eb4e-4468-9903-e77321e9683a','6368a950-3ef1-45f1-83ca-5215558fc329','5310','Utilities: Internet','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('88cea15d-51f3-49bf-95f8-6b4eff4990d3','6368a950-3ef1-45f1-83ca-5215558fc329','1010','Cash in Hand','ASSET',NULL,'DEBIT',1,1,'BDT','{\"role\": \"CASH\"}','2026-12-13 16:30:40','2026-12-13 16:30:40'),
('8a345f5a-40f9-41d5-9fa1-743821f0aba9','6368a950-3ef1-45f1-83ca-5215558fc329','3900','Retained Earnings','EQUITY',NULL,'CREDIT',1,1,'BDT','{\"role\": \"RETAINED_EARNINGS\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('94f03ce5-521c-421c-a40c-b1d876fd50db','6368a950-3ef1-45f1-83ca-5215558fc329','4090','Cashback & Rewards','INCOME',NULL,'CREDIT',0,1,'BDT','{\"role\": \"CASHBACK_INCOME\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('9e00d22f-92ec-427c-80c8-0e38773e0cf4','6368a950-3ef1-45f1-83ca-5215558fc329','5400','Personal: Dues Paid to Friends/Family','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('a1a21a06-6ee8-4a6b-a258-8119cc2589d7','6368a950-3ef1-45f1-83ca-5215558fc329','4080','Other Income','INCOME',NULL,'CREDIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('a1eefa02-7652-4819-967f-e42a8c576b34','6368a950-3ef1-45f1-83ca-5215558fc329','3000','Opening Balance Equity','EQUITY',NULL,'CREDIT',1,1,'BDT','{\"role\": \"OPENING_EQUITY\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('a2580402-227c-4524-8413-0fe168b697ff','6368a950-3ef1-45f1-83ca-5215558fc329','1100','Bank Asia','ASSET',NULL,'DEBIT',0,1,'BDT','{\"role\": \"SALARY_ACCOUNT\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('ad3fa548-0493-4610-8aae-d3b0dff5fe95','6368a950-3ef1-45f1-83ca-5215558fc329','5100','Bank Charges','EXPENSE',NULL,'DEBIT',1,1,'BDT','{\"role\": \"BANK_CHARGES\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('b12edca2-9b40-4dd5-b4d8-af48c263a268','6368a950-3ef1-45f1-83ca-5215558fc329','4040','Gifts & Grants','INCOME',NULL,'CREDIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('bfa5daa8-8040-4fe2-bb57-ba33dd32f21e','6368a950-3ef1-45f1-83ca-5215558fc329','1300','DPS Savings','ASSET',NULL,'DEBIT',0,1,'BDT','{\"role\": \"DPS\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('c696eb1c-c280-4806-8be5-8c906df87400','6368a950-3ef1-45f1-83ca-5215558fc329','1200','bKash Wallet','ASSET',NULL,'DEBIT',0,1,'BDT','{\"role\": \"WALLET\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('d23d84bf-3b17-4f08-8b46-b6696eb45ee8','6368a950-3ef1-45f1-83ca-5215558fc329','4030','Business Income','INCOME',NULL,'CREDIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('d3881a2e-95f3-4265-81a0-6876d81462e3','6368a950-3ef1-45f1-83ca-5215558fc329','5020','Food & Groceries','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('d9431b29-aaea-4478-8f2f-6416a5efdee5','6368a950-3ef1-45f1-83ca-5215558fc329','1110','BRAC Bank','ASSET',NULL,'DEBIT',0,1,'BDT','{\"role\": \"BANK\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('d9ac457a-4454-4115-8d09-c8c61f1781c1','6368a950-3ef1-45f1-83ca-5215558fc329','5050','Healthcare','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('d9b102ed-784b-400b-a2bf-dd91b6c90d1a','6368a950-3ef1-45f1-83ca-5215558fc329','5110','ATM Fees','EXPENSE',NULL,'DEBIT',1,1,'BDT','{\"role\": \"ATM_FEES\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('dda92bef-4eb1-4eff-95e6-66064cfa624e','6368a950-3ef1-45f1-83ca-5215558fc329','5900','Miscellaneous Expense','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('e56d770b-384b-4cfa-a9a3-d21bd47d1c6d','6368a950-3ef1-45f1-83ca-5215558fc329','5060','Shopping & Family','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('eb962c55-a7ed-48e1-a235-44827b25e4c2','6368a950-3ef1-45f1-83ca-5215558fc329','4010','Salary','INCOME',NULL,'CREDIT',1,1,'BDT','{\"role\": \"SALARY_INCOME\"}','2026-12-13 16:30:41','2026-12-13 16:30:41'),
('fbf44b19-d57f-452a-83f6-57f3cfa1b2ec','6368a950-3ef1-45f1-83ca-5215558fc329','5300','Utilities','EXPENSE',NULL,'DEBIT',0,1,'BDT','{}','2026-12-13 16:30:41','2026-12-13 16:30:41');

/*Table structure for table `mcp_tokens` */

DROP TABLE IF EXISTS `mcp_tokens`;

CREATE TABLE `mcp_tokens` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `token_prefix` varchar(24) NOT NULL,
  `token_hash` char(64) NOT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `revoked_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mcp_tokens_hash` (`token_hash`),
  KEY `idx_mcp_tokens_user` (`user_id`,`revoked_at`),
  CONSTRAINT `fk_mcp_tokens_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `mcp_tokens` */

/*Table structure for table `notifications` */

DROP TABLE IF EXISTS `notifications`;

CREATE TABLE `notifications` (
  `id` varchar(36) NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `target_user_id` varchar(36) DEFAULT NULL,
  `read_by` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `cleared_by` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_notification_target` (`target_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `notifications` */

/*Table structure for table `payables` */

DROP TABLE IF EXISTS `payables`;

CREATE TABLE `payables` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `counterparty` text NOT NULL,
  `principal` decimal(15,2) NOT NULL,
  `paid_amount` decimal(15,2) NOT NULL DEFAULT '0.00',
  `kind` enum('borrowed_cash','unpaid_expense') NOT NULL,
  `category_id` varchar(36) DEFAULT NULL,
  `account_id` varchar(36) DEFAULT NULL,
  `due_date` date DEFAULT NULL,
  `note` text,
  `status` enum('open','settled','cancelled') NOT NULL DEFAULT 'open',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_payables_user_status_due` (`user_id`,`status`,`due_date`),
  KEY `fk_payables_category` (`category_id`),
  KEY `fk_payables_account` (`account_id`),
  CONSTRAINT `fk_payables_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_payables_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_payables_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ck_payables_paid_lte_principal` CHECK ((`paid_amount` <= `principal`)),
  CONSTRAINT `payables_chk_1` CHECK ((`principal` > 0)),
  CONSTRAINT `payables_chk_2` CHECK ((`paid_amount` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `payables` */

insert  into `payables`(`id`,`user_id`,`counterparty`,`principal`,`paid_amount`,`kind`,`category_id`,`account_id`,`due_date`,`note`,`status`,`created_at`,`updated_at`) values 
('3fa03617-002a-4ac8-b09e-6fa3f37d3af4','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:uAENH0o8MNr/QcmZ:/TH1A0iWFI08WF07XHulrA==:1HDGAIc=',1000.00,1000.00,'unpaid_expense','bb0dd9f8-222f-492c-ae1b-1e0d66c25cf6',NULL,'2026-12-31','abmiti:v1:kyBBcBkfxwXItRPC:5iil32YM1syHIkKM+2xEgg==:yW4InaUJKbCyGllmyEzS/TQgr1IraA==','settled','2026-12-13 16:36:11','2026-12-13 16:44:04'),
('a3d99956-3fe3-4975-955d-54be1ce34357','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:MRm4oSnSzm2Sr8dR:67BnIegQUc7pGAI4skCXKA==:sXbOwBsFs8asJQ==',31000.00,0.00,'unpaid_expense','f6d6bc42-ea37-4d8a-860f-b722294c291c',NULL,'2027-03-31','abmiti:v1:Iu/UESl766VSwzeN:hZFYp1jVzGeehdcwKHfRdw==:sNrcPPBXgIfyjgTjoaGV1EabREfpqINb/pi2Vk/GYHk=','open','2026-12-13 16:37:45','2026-12-13 16:37:45'),
('be068cec-36d5-47b6-b705-8515b63781a8','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:9WM1kcaucpgG23Jh:5DVXZhmz3i8kyBnwVBDfeg==:WxpoyZdE6KC/ZgehpKI=',50000.00,0.00,'unpaid_expense','203f18b3-3dba-4583-8744-9a85fddcc21f',NULL,'2027-03-31','abmiti:v1:gpgApRIYQU7E/YN2:pgGYT1pG7fZmr1MVheteJA==:rU3BQe6/YzEdWsNFHxuWNrOqkQ==','open','2026-12-13 16:37:04','2026-12-13 16:37:04');

/*Table structure for table `payments` */

DROP TABLE IF EXISTS `payments`;

CREATE TABLE `payments` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `transaction_id` varchar(80) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `plan` varchar(30) NOT NULL,
  `status` varchar(20) NOT NULL,
  `gateway_data` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_id` (`transaction_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `payments` */

/*Table structure for table `periods` */

DROP TABLE IF EXISTS `periods`;

CREATE TABLE `periods` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `mode` enum('CALENDAR','SALARY_CYCLE') NOT NULL,
  `label` varchar(40) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `status` enum('OPEN','LOCKED') NOT NULL DEFAULT 'OPEN',
  `salary_entry_id` varchar(36) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_periods_user_mode_label` (`user_id`,`mode`,`label`),
  KEY `idx_periods_user_dates` (`user_id`,`mode`,`start_date`,`end_date`),
  CONSTRAINT `fk_periods_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `periods` */

/*Table structure for table `receivables` */

DROP TABLE IF EXISTS `receivables`;

CREATE TABLE `receivables` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `counterparty` text NOT NULL,
  `principal` decimal(15,2) NOT NULL,
  `received_amount` decimal(15,2) NOT NULL DEFAULT '0.00',
  `kind` enum('lent_cash','unpaid_income') NOT NULL,
  `category_id` varchar(36) DEFAULT NULL,
  `account_id` varchar(36) DEFAULT NULL,
  `due_date` date DEFAULT NULL,
  `note` text,
  `status` enum('open','settled','cancelled') NOT NULL DEFAULT 'open',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_receivables_user_status_due` (`user_id`,`status`,`due_date`),
  KEY `fk_receivables_category` (`category_id`),
  KEY `fk_receivables_account` (`account_id`),
  CONSTRAINT `fk_receivables_account` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_receivables_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_receivables_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ck_receivables_received_lte_principal` CHECK ((`received_amount` <= `principal`)),
  CONSTRAINT `receivables_chk_1` CHECK ((`principal` > 0)),
  CONSTRAINT `receivables_chk_2` CHECK ((`received_amount` >= 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `receivables` */

insert  into `receivables`(`id`,`user_id`,`counterparty`,`principal`,`received_amount`,`kind`,`category_id`,`account_id`,`due_date`,`note`,`status`,`created_at`,`updated_at`) values 
('18d09b18-ecdd-4d47-8e9b-a8480969e427','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:rMQUY9V0jVNrhGIr:gUKFm5uLKIo3zj08THgtRQ==:IdJwQjVWFTcdcCKCBo3CQg==',10000.00,0.00,'unpaid_income','b0be0c67-5088-433a-8546-ea525bb4b599',NULL,'2028-11-09','abmiti:v1:Aq/YHwxTwFgtk68N:vLHs1wlSiKC3Bt+DLViSNQ==:QnuLJ3avwV7SwlPNrQpDTiU0Cm1RgG2W','open','2026-12-13 16:41:11','2026-12-13 16:41:11'),
('90e5f70b-a0a7-41ac-99fc-dcd27320f148','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:wWUvkXtpvhxfi6HP:qZABtJLtfedOFwPGx349Ew==:xRnRf7VbR7AujuZi3zo=',68300.00,0.00,'unpaid_income','b0be0c67-5088-433a-8546-ea525bb4b599',NULL,'2027-12-31','abmiti:v1:KtbzL6bYQUmaHazM:caJL8TIVycHkP/gpKg6nnw==:cbQ00NFrurOie4JfoX7Vz4rNPV3p','open','2026-12-13 16:38:41','2026-12-13 16:38:41'),
('fa51a927-acd3-4556-84c5-a4d8dc9930a4','6368a950-3ef1-45f1-83ca-5215558fc329','abmiti:v1:01vN5XglXaAtqr7m:VEmP6NRaK5zxOyvQSpvE5w==:KYYCblzImwPT',35000.00,0.00,'lent_cash',NULL,NULL,'2027-12-31','abmiti:v1:uy/MZ06V8W38xGY6:qGXCR07dO3WjQ1oW0bSB/A==:TiaXPUMfJZO6HInZPgobr/M=','open','2026-12-13 16:40:00','2026-12-13 16:40:00');

/*Table structure for table `recurring_income_rules` */

DROP TABLE IF EXISTS `recurring_income_rules`;

CREATE TABLE `recurring_income_rules` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `account_id` varchar(36) NOT NULL,
  `income_account_id` varchar(36) NOT NULL,
  `label` varchar(80) NOT NULL,
  `expected_amount` decimal(18,2) DEFAULT NULL,
  `tolerance_pct` decimal(5,2) NOT NULL DEFAULT '15.00',
  `window_start_day` tinyint NOT NULL DEFAULT '1',
  `window_end_day` tinyint NOT NULL DEFAULT '15',
  `detection_mode` enum('LARGEST_CREDIT_IN_WINDOW','AMOUNT_TOLERANCE','BOTH') NOT NULL DEFAULT 'LARGEST_CREDIT_IN_WINDOW',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_recurring_income_user` (`user_id`,`is_active`),
  CONSTRAINT `fk_recurring_income_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `recurring_income_rules` */

insert  into `recurring_income_rules`(`id`,`user_id`,`account_id`,`income_account_id`,`label`,`expected_amount`,`tolerance_pct`,`window_start_day`,`window_end_day`,`detection_mode`,`is_active`,`created_at`,`updated_at`) values 
('45d26dfb-55a7-4c3e-a84a-d55c4270ebcc','6368a950-3ef1-45f1-83ca-5215558fc329','a2580402-227c-4524-8413-0fe168b697ff','eb962c55-a7ed-48e1-a235-44827b25e4c2','Salary',NULL,15.00,1,15,'LARGEST_CREDIT_IN_WINDOW',1,'2026-12-13 16:30:41','2026-12-13 16:30:41');

/*Table structure for table `schema_migrations` */

DROP TABLE IF EXISTS `schema_migrations`;

CREATE TABLE `schema_migrations` (
  `version` varchar(255) NOT NULL,
  `applied_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `schema_migrations` */

insert  into `schema_migrations`(`version`,`applied_at`) values 
('000_create_schema_migrations.sql','2026-09-29 12:32:26'),
('001_create_users.sql','2026-09-29 12:32:26'),
('002_create_categories.sql','2026-09-29 12:32:26'),
('003_create_accounts.sql','2026-09-29 12:32:27'),
('004_create_entries.sql','2026-09-29 12:32:27'),
('005_migrate_budgets.sql','2026-09-29 12:32:27'),
('006_create_budget_lines.sql','2026-09-29 12:32:27'),
('007_create_budget_line_categories.sql','2026-09-29 12:32:27'),
('008_create_budget_sub_items.sql','2026-09-29 12:32:27'),
('009_add_google_oauth.sql','2026-09-29 12:32:27'),
('010_admin_content_payments.sql','2026-09-29 12:32:27'),
('011_add_blog_thumbnail.sql','2026-10-01 12:56:19'),
('012_add_is_resolved_to_contact_messages.sql','2026-10-04 15:39:20'),
('013_add_cleared_by_to_notifications.sql','2026-10-04 16:26:22'),
('014_fix_emoji_charset.sql','2026-12-13 15:27:44'),
('015_payables.sql','2026-11-02 14:35:06'),
('016_budget_line_categories_budget_id.sql','2026-12-13 15:27:44'),
('017_receivables.sql','2026-11-02 14:35:07'),
('018_quick_expenses.sql','2026-11-02 14:51:48'),
('019_encrypt_personal_text.sql','2026-12-13 15:27:46'),
('020_mcp_tokens.sql','2026-12-13 15:27:46'),
('021_accounting_v2.sql','2026-12-13 15:29:05');

/*Table structure for table `site_config` */

DROP TABLE IF EXISTS `site_config`;

CREATE TABLE `site_config` (
  `config_key` varchar(80) NOT NULL,
  `config_value` json NOT NULL,
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `site_config` */

/*Table structure for table `source_events` */

DROP TABLE IF EXISTS `source_events`;

CREATE TABLE `source_events` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `channel` enum('SMS','SCREENSHOT','IMPORT') NOT NULL,
  `sender` varchar(120) NOT NULL,
  `raw_payload` text NOT NULL,
  `payload_hash` char(64) NOT NULL,
  `parsed_json` json DEFAULT NULL,
  `parse_status` enum('PARSED','NEEDS_REVIEW','IGNORED','FAILED_REVERSED') NOT NULL,
  `confidence` enum('high','medium','low') NOT NULL DEFAULT 'medium',
  `linked_entry_ids` json NOT NULL,
  `event_timestamp` timestamp NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_source_events_user_hash` (`user_id`,`payload_hash`),
  KEY `idx_source_events_user_status` (`user_id`,`parse_status`),
  KEY `idx_source_events_user_time` (`user_id`,`event_timestamp`),
  CONSTRAINT `fk_source_events_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `source_events` */

insert  into `source_events`(`id`,`user_id`,`channel`,`sender`,`raw_payload`,`payload_hash`,`parsed_json`,`parse_status`,`confidence`,`linked_entry_ids`,`event_timestamp`,`created_at`) values 
('0cce0959-3848-42dc-87a3-9ed690368095','6368a950-3ef1-45f1-83ca-5215558fc329','SMS','BankAsia','BDT 1000 Has Been Transferred To A/C *********8323. A/C Available Balance BDT 50702.25','622fd123e6c4d959835d040476f4e08ef35239be08f296827a2800a8288f3d22','{\"rawText\": \"BDT 1000 Has Been Transferred To A/C *********8323. A/C Available Balance BDT 50702.25\", \"feePaisa\": 0, \"direction\": \"DEBIT\", \"timestamp\": \"2026-12-13T10:42:24.709Z\", \"amountPaisa\": 832300, \"institution\": \"BANK_ASIA\", \"counterparty\": \"*********8323\", \"balanceAfterPaisa\": 5070225, \"suggestedCategoryCode\": \"5400\"}','NEEDS_REVIEW','high','[]','2026-12-13 10:42:25','2026-12-13 16:42:24');

/*Table structure for table `subscriptions` */

DROP TABLE IF EXISTS `subscriptions`;

CREATE TABLE `subscriptions` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `transaction_id` varchar(80) NOT NULL,
  `plan` varchar(30) NOT NULL,
  `starts_at` datetime NOT NULL,
  `expires_at` datetime NOT NULL,
  `status` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_id` (`transaction_id`),
  KEY `idx_subscriptions_user_id` (`user_id`),
  KEY `idx_subscriptions_status` (`status`),
  KEY `idx_subscriptions_expires_at` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `subscriptions` */

/*Table structure for table `users` */

DROP TABLE IF EXISTS `users`;

CREATE TABLE `users` (
  `id` varchar(36) NOT NULL,
  `name` text NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) DEFAULT NULL,
  `budget` decimal(15,2) NOT NULL DEFAULT '0.00',
  `avatar` text,
  `google_id` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `user_type` enum('admin','user') NOT NULL DEFAULT 'user',
  `quick_expenses` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_google_id` (`google_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

/*Data for the table `users` */

insert  into `users`(`id`,`name`,`email`,`password`,`budget`,`avatar`,`google_id`,`created_at`,`updated_at`,`user_type`,`quick_expenses`) values 
('00c6f06d-96af-408a-94b7-2baac34044aa','abmiti:v1:Dm3Clm83PQJ9WN3q:QKEuNUBuimQeb7moHuGVzA==:hTMWX/k=','admin@gmail.com','$2a$12$X1NVfwEfBMc8dKIrnpZ3tO6echwdgN2Nv0y1bIOaCv2yl5DcLdkVK',0.00,NULL,NULL,'2026-11-12 16:46:51','2026-11-12 16:46:51','user',NULL),
('37445b52-e3b3-4032-a03a-8b32d3924696','abmiti:v1:jB+RrsRpeic32fen:G9EyJ1PwhcixMP/9bv+R3w==:PDYvIw==','test@abmiti.com','$2a$12$eXOEe.rdPm6yt6GDfmvIHujNVdgUJcLfpfxPaz2z6rV637Y5rGsP2',0.00,NULL,NULL,'2026-11-12 17:01:40','2026-11-12 17:01:40','user',NULL),
('3cb76480-a8a1-4e4e-8a88-144406c29bf9','Admin','admin@abmiti.com','$2a$12$JuSdxpFkWvdszVLhoEZ42uSJUEUjz8XsOXDaFR8quGmlbrsrMomBq',0.00,'?',NULL,'2026-09-29 12:34:39','2026-09-29 12:35:28','admin',NULL),
('6368a950-3ef1-45f1-83ca-5215558fc329','MsM Robin','robin@abmiti.com','$2a$12$3kWqqhXBFkPlVfI2hHC/NuZLNFulClX4htZX8kJzYrHZpOQtSwOfW',0.00,'?',NULL,'2026-09-29 12:37:02','2026-11-02 14:55:33','user','[]'),
('78d602b1-0a9c-42b2-a72c-eef3d009c91e','abmiti:v1:IznVMDDJksqvkY0q:CtD3ScoQewvGhW/d1JR1FQ==:SIXMFfA=','admin@example.com','$2a$12$GPXPN0NQJcI9wRLozETfW.gkFlsKTZ535H6M72D4z8V4Mk1QCQMj6',0.00,NULL,NULL,'2026-11-12 16:45:05','2026-11-12 16:45:05','user',NULL),
('c919902d-21fc-4e7f-9f15-9b48648d20b9','abmiti:v1:67g16m+Di4W0dXAv:BJ/66mZvRezN0cmxZdgwLw==:gy+vyrs=','admin2@gmail.com','$2a$12$eSOJO9OnkVsmatAygGBUuup2/L.XokcwOo94.lxtljj3vRxXVyEnu',0.00,NULL,NULL,'2026-11-12 16:49:44','2026-11-12 16:49:44','user',NULL),
('e6f7a30a-5a9e-46be-a563-956170077a51','Layout Tester','layout.tester@abmiti.local','$2a$12$4/a0U3NT5qdT9GURFUri4uzFCZHZ0ZQEnKWUQAe.Uke5rGlUHwUjG',0.00,NULL,NULL,'2026-10-07 11:08:16','2026-10-07 11:08:16','user',NULL),
('fc6cad2e-421c-4ae2-82d3-7e248cf8c542','abmiti:v1:o5HVIPHVvBloWhpJ:GfdqiELKaajgEtzqUY6MMQ==:pYip/wM=','admin1@gmail.com','$2a$12$hss6qGrt8AsPkblWGiggHe7CoyDpX5poWrv9uE.Wa4EOCtDLKvF.G',0.00,NULL,NULL,'2026-11-12 16:47:04','2026-11-12 16:47:04','user',NULL);

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;
